import type { Query } from '@sqb/builder';
import _debug from 'debug';
import {
  createPool,
  Pool as LightningPool,
  type PoolConfiguration,
  type PoolFactory,
  PoolState,
} from 'lightning-pool';
import { AsyncEventEmitter } from 'node-events-async';
import { coerceToBoolean, coerceToInt } from 'putil-varhelpers';
import type { Maybe, Type } from 'ts-gems';
import { EntityMetadata } from '../orm/model/entity-metadata.js';
import { Repository } from '../orm/repository.class.js';
import type { Adapter } from './adapter.js';
import { AdapterRegistry } from './extensions.js';
import { SqbConnection } from './sqb-connection.js';
import type {
  ClientConfiguration,
  ClientDefaults,
  ConnectionOptions,
  QueryExecuteOptions,
  QueryRequest,
  QueryResult,
  TransactionFunction,
} from './types.js';

const debug = _debug('sqb:client');
const inspect = Symbol.for('nodejs.util.inspect.custom');

/** Events emitted by a {@link SqbClient}. */
export interface SqbClientEvents {
  /** Emitted whenever any connection acquired from this client executes a query. */
  execute: (request: QueryRequest) => void;
  /** Emitted when the underlying pool (or a connection acquired from it) reports an error. */
  error: (error: Error) => void;
  /** Emitted when the pool starts shutting down (`close()` was called, before it finishes). */
  closing: () => void;
  /** Emitted once the pool has fully shut down. */
  close: () => void;
  /** Emitted whenever a connection is acquired, awaited before the connection is handed to the caller - lets listeners run setup (e.g. `SET search_path`) on every acquired connection. */
  acquire: (connection: SqbConnection) => Promise<void>;
  /** Emitted if pooled resources have to be force-terminated during shutdown. */
  terminate: () => void;
  /** Emitted when an acquired connection is returned to the pool. */
  'connection-return': (connection: SqbConnection) => Promise<void>;
}

/**
 * A pooled database client: the main entry point of `@sqb/connect`.
 * It finds the {@link Adapter} for `config.driver` or `config.dialect`,
 * keeps a `lightning-pool` connection pool on top of it, and runs queries
 * directly (`execute()`) or through repositories (`getRepository()`).
 *
 * Every connection from `acquire()` or `execute()` comes from this pool.
 * `close()` shuts the whole pool down.
 *
 * Events (see {@link SqbClientEvents}): `execute`, `error`, `closing`,
 * `close`, `acquire`, `terminate` and `connection-return`.
 *
 * @example
 * ```ts
 * import '@sqb/postgres';
 * import { SqbClient } from '@sqb/connect';
 *
 * const client = new SqbClient({
 *   dialect: 'postgres',
 *   host: 'localhost',
 *   database: 'mydb',
 * });
 *
 * const result = await client.execute('select * from customers where id = $1', {
 *   params: [1],
 * });
 * console.log(result.rows);
 *
 * await client.close();
 * ```
 */
export class SqbClient extends AsyncEventEmitter<SqbClientEvents> {
  private readonly _adapter: Adapter;
  private readonly _pool: LightningPool<Adapter.Connection>;
  private readonly _defaults: ClientDefaults;
  private readonly _entities: Record<string, Type> = {};
  /** The configuration this client was constructed with. */
  readonly config: ClientConfiguration;

  /**
   * Creates the client and its connection pool.
   *
   * @param config - Names the database and driver, and sets pool options and query defaults.
   * @throws TypeError If `config` is not an object.
   * @throws Error If neither `config.driver` nor `config.dialect` is given, or the one given has no registered {@link Adapter}. Import the adapter package first (for example `import '@sqb/postgres'`) so it registers itself.
   */
  constructor(config: ClientConfiguration) {
    super();
    if (!(config && typeof config === 'object'))
      throw new TypeError('Configuration object required');

    this.config = config;
    let adapter;
    if (config.driver) {
      adapter = AdapterRegistry.findDriver(config.driver);
      if (!adapter)
        throw new Error(
          `No database adapter registered for "${config.driver}" driver`,
        );
    } else if (config.dialect) {
      adapter = AdapterRegistry.findDialect(config.dialect);
      if (!adapter)
        throw new Error(
          `No database adapter registered for "${config.dialect}" dialect`,
        );
    }
    if (!adapter)
      throw new Error(
        `You must provide one of "driver" or "dialect" properties`,
      );

    this._adapter = adapter;

    this._defaults = config.defaults || {};

    const poolOptions: PoolConfiguration = {};
    const popts = config.pool || {};
    poolOptions.acquireMaxRetries = coerceToInt(popts.acquireMaxRetries, 0);
    poolOptions.acquireRetryWait = coerceToInt(popts.acquireRetryWait, 2000);
    poolOptions.acquireTimeoutMillis = coerceToInt(
      popts.acquireTimeoutMillis,
      0,
    );
    poolOptions.idleTimeoutMillis = coerceToInt(popts.idleTimeoutMillis, 30000);
    poolOptions.fifo = coerceToBoolean(popts.fifo, true);
    poolOptions.houseKeepInterval = coerceToInt(popts.houseKeepInterval, 1000);
    poolOptions.max = coerceToInt(popts.max, 10);
    poolOptions.maxQueue = coerceToInt(popts.maxQueue, 1000);
    poolOptions.maxUses = coerceToInt(popts.maxUses, 0);
    poolOptions.min = coerceToInt(popts.min, 0);
    poolOptions.minIdle = coerceToInt(popts.minIdle, 0);
    /* The pool calls `validate` only when this is on. It is always on, so that
       a connection the driver knows is closed is never handed out; the user's
       `validation` option decides whether `validate` also queries the server. */
    poolOptions.validation = true;
    const testOnAcquire = coerceToBoolean(popts.validation, false);

    const cfg = { ...config };
    const poolFactory: PoolFactory<Adapter.Connection> = {
      create: () => adapter.connect(cfg),
      destroy: instance => instance.close(),
      reset: async instance => instance.reset(),
      validate: instance => {
        if (instance.isAlive?.() === false) return false;
        return testOnAcquire ? instance.test() : true;
      },
    };

    this._pool = createPool<Adapter.Connection>(poolFactory, poolOptions);
    this._pool.on('closing', () => this.emit('closing'));
    this._pool.on('close', () => this.emit('close'));
    this._pool.on('terminate', () => this.emit('terminate'));
    // @ts-ignore
    this._pool.on('error', (...args: any[]) => this.emit('error', ...args));
  }

  /** Default query-execution behavior for connections acquired from this client (from `config.defaults`). */
  get defaults(): ClientDefaults {
    return this._defaults;
  }

  /**
   * Returns dialect
   */
  get dialect() {
    return this._adapter.dialect;
  }

  /**
   * Returns database driver name
   */
  get driver() {
    return this._adapter.driver;
  }

  /**
   * Returns true if pool is closed
   */
  get isClosed() {
    return this._pool.state === PoolState.CLOSED;
  }

  /** The underlying `lightning-pool` connection pool. Use it to read pool statistics. */
  get pool(): LightningPool {
    return this._pool;
  }

  /**
   * Takes a connection from the pool, passes it to `fn`, and releases it
   * when `fn` settles, also when it throws. Every `acquire` listener runs
   * on the connection before `fn` gets it.
   *
   * @param fn - Callback that receives the connection.
   * @param options - Connection options. With `autoCommit: false` the first
   *   query starts a transaction: call `connection.commit()`, or the changes
   *   are rolled back when the connection is released.
   * @returns What `fn` returns.
   *
   * @example
   * ```ts
   * await client.acquire(async connection => {
   *   await connection.startTransaction();
   *   await connection.execute('update accounts set balance = 0');
   *   await connection.commit();
   * });
   * ```
   */
  async acquire(
    fn: TransactionFunction,
    options?: ConnectionOptions,
  ): Promise<any>;
  /**
   * Takes a connection from the pool. You must call `connection.release()`
   * when done. The `acquire(fn)` form releases it for you.
   *
   * @param options - Connection options. With `autoCommit: false` the first
   *   query starts a transaction: call `connection.commit()`, or the changes
   *   are rolled back when the connection is released.
   * @returns The acquired connection.
   */
  async acquire(options?: ConnectionOptions): Promise<SqbConnection>;
  async acquire(arg0?: any, arg1?: any): Promise<any> {
    debug('acquire');
    if (typeof arg0 === 'function') {
      const connection = await this.acquire(arg1 as ConnectionOptions);
      try {
        return await arg0(connection);
      } finally {
        connection.release();
      }
    }
    const options = arg0 as ConnectionOptions;
    const adapterConnection = await this._pool.acquire();
    const opts = { autoCommit: this.defaults.autoCommit, ...options };
    const connection = new SqbConnection(this, adapterConnection, opts);
    await this.emitAsyncSerial('acquire', connection);
    connection.on('execute', (request: QueryRequest) =>
      this.emit('execute', request),
    );
    connection.on('error', (error: Error) => this.emit('error', error));
    connection.on('close', () =>
      this.emitAsyncSerial('connection-return', connection),
    );
    return connection;
  }

  /**
   * Shuts down the pool and closes all its connections.
   *
   * @param terminateWait - Milliseconds to wait for in-use connections to be released before force-terminating them; omitted waits indefinitely.
   */
  async close(terminateWait?: number): Promise<void> {
    return this._pool.closeAsync(terminateWait);
  }

  /**
   * Takes a connection from the pool, runs one query on it, and releases
   * the connection. In cursor mode the connection stays in use until the
   * returned cursor is closed.
   *
   * @param query - A raw SQL string, or a `@sqb/builder` query.
   * @param options - Execution options (params, `cursor`, `autoCommit`, and so on).
   * @returns The query result.
   * @throws SQBError If the driver reports an error. See {@link SqbConnection.execute}.
   *
   * @example
   * ```ts
   * import { Select } from '@sqb/builder';
   *
   * const result = await client.execute(
   *   Select().from('customers').where({ id: 1 }),
   * );
   * ```
   */
  async execute(
    query: string | Query,
    options?: QueryExecuteOptions,
  ): Promise<QueryResult> {
    debug('execute');
    const connection = await this.acquire();
    try {
      const qr = await connection.execute(query, options);
      if (qr && qr.cursor) {
        connection.retain();
        qr.cursor.once('close', () => connection.release());
      }
      return qr;
    } finally {
      connection.release();
    }
  }

  /**
   * Takes a connection from the pool, calls its `test()` and releases it.
   * Use it as a health check.
   */
  async test(): Promise<void> {
    const connection = await this.acquire();
    try {
      await connection.test();
    } finally {
      connection.release();
    }
  }

  /**
   * Creates a {@link Repository} for an `@Entity` class. Each repository
   * call takes its own connection from this client's pool and releases it.
   * Use {@link SqbConnection.getRepository} to run inside a transaction.
   *
   * @param entity - An `@Entity` class.
   * @param opts - `schema` sets the schema the repository's queries run against.
   * @returns A new repository.
   * @throws Error If `entity` is a class without `@Entity` metadata.
   *
   * @example
   * ```ts
   * const repo = client.getRepository(Customer);
   * const customer = await repo.findById(1);
   * ```
   */
  getRepository<T>(entity: Type<T>, opts?: { schema?: string }): Repository<T>;
  /**
   * Nothing registers entity names, so this form always throws.
   *
   * @param entity - The name of an entity class.
   * @param opts - `schema` sets the schema the repository's queries run against.
   * @throws Error Always: `Repository "<name>" is not registered`.
   * @deprecated Pass the entity class instead. Will be removed in 7.0.0.
   */
  getRepository<T>(entity: string, opts?: { schema?: string }): Repository<T>;
  /**
   * Accepts either form. A string always throws.
   *
   * @deprecated Pass the entity class instead. The string form will be removed in 7.0.0.
   */
  getRepository<T>(
    entity: Type<T> | string,
    opts?: { schema?: string },
  ): Repository<T>;
  getRepository<T>(
    entity: Type<T> | string,
    opts?: { schema?: string },
  ): Repository<T> {
    let ctor;
    if (typeof entity === 'string') {
      ctor = this.getEntity<T>(entity);
      if (!ctor) throw new Error(`Repository "${entity}" is not registered`);
    } else ctor = entity;
    const entityDef = EntityMetadata.get(ctor);
    if (!entityDef)
      throw new Error(`You must provide an @Entity annotated constructor`);
    return new Repository<T>(entityDef, this, opts?.schema);
  }

  /**
   * Nothing registers entity names, so this always returns `undefined`.
   *
   * @deprecated Use the entity class directly. Will be removed in 7.0.0.
   */
  getEntity<T>(name: string): Maybe<Type<T>> {
    return this._entities[name] as Type<T>;
  }

  /** Returns a short description, such as `[object SqbClient(postgres)]`. */
  toString() {
    return (
      '[object ' +
      Object.getPrototypeOf(this).constructor.name +
      '(' +
      this.dialect +
      ')]'
    );
  }

  /** Returns the same text as `toString()`, for Node's `util.inspect`. */
  [inspect]() {
    return this.toString();
  }
}
