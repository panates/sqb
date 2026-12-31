import { isQuery, Query } from '@sqb/builder';
import assert from 'assert';
import _debug from 'debug';
import { AsyncEventEmitter } from 'node-events-async';
import { TaskQueue } from 'power-tasks';
import {
  coalesce,
  coerceToBoolean,
  coerceToInt,
  coerceToString,
} from 'putil-varhelpers';
import type { Type } from 'ts-gems';
import { EntityMetadata } from '../orm/model/entity-metadata.js';
import { Repository } from '../orm/repository.class.js';
import type { Adapter } from './adapter.js';
import { Cursor } from './cursor.js';
import {
  callFetchHooks,
  normalizeRowsToArrayRows,
  normalizeRowsToObjectRows,
  wrapAdapterFields,
} from './helpers.js';
import type { SqbClient } from './sqb-client.js';
import { SQBError } from './sqb-error.js';
import type {
  ConnectionOptions,
  ExecuteHookFunction,
  FetchFunction,
  FieldNaming,
  QueryExecuteOptions,
  QueryRequest,
  QueryResult,
} from './types.js';

const debug = _debug('sqb:connection');

/** Events emitted by a {@link SqbConnection}. */
export interface SqbConnectionEvents {
  /** Emitted once this connection is actually returned to the pool (refCount reached 0). */
  close: () => void;
  /** Emitted whenever a query is executed on this connection. */
  execute: (request: QueryRequest) => void;
  /** Emitted when query execution fails. */
  error: (error: Error) => void;
  /** Emitted when the reference count is incremented via `retain()`. */
  retain: (refCount: number) => void;
  /** Emitted when the reference count is decremented via `release()`. */
  release: (refCount: number) => void;
  /** Emitted after `startTransaction()` succeeds. */
  'start-transaction': () => void;
  /** Emitted after `setSavepoint()` succeeds. */
  'set-savepoint': () => void;
  /** Emitted after `releaseSavepoint()` succeeds. */
  'release-savepoint': () => void;
  /** Emitted after `rollbackSavepoint()` succeeds. */
  'rollback-savepoint': () => void;
  /** Emitted after `commit()` succeeds. */
  commit: () => void;
  /** Emitted after `rollback()` succeeds. */
  rollback: () => void;
}

/**
 * One connection taken from a {@link SqbClient}'s pool, returned by
 * `SqbClient.acquire()`. It runs queries, controls transactions and
 * savepoints, and reads or changes the active schema.
 *
 * A connection is reference counted. It starts with a count of 1.
 * `retain()` adds one, `release()` removes one, and the connection goes
 * back to the pool when the count reaches 0. A query run in cursor mode
 * holds a reference until its cursor is closed.
 *
 * You do not create a `SqbConnection` yourself.
 *
 * Events (see {@link SqbConnectionEvents}): `close`, `execute`, `error`,
 * `retain`, `release`, `start-transaction`, `set-savepoint`,
 * `release-savepoint`, `rollback-savepoint`, `commit` and `rollback`.
 *
 * @example
 * ```ts
 * const connection = await client.acquire();
 * try {
 *   await connection.startTransaction();
 *   await connection.execute('insert into logs (msg) values ($1)', {
 *     params: ['hello'],
 *   });
 *   await connection.commit();
 * } catch (e) {
 *   await connection.rollback();
 *   throw e;
 * } finally {
 *   connection.release();
 * }
 * ```
 */
export class SqbConnection extends AsyncEventEmitter<SqbConnectionEvents> {
  private _intlcon?: Adapter.Connection;
  private readonly _tasks = new TaskQueue();
  private readonly _options?: ConnectionOptions;
  private _inTransaction: boolean = false;
  private _refCount = 1;

  /**
   * Wraps a pooled driver connection. `SqbClient.acquire()` calls this;
   * you do not need to.
   *
   * @param client - The `SqbClient` this connection was acquired from.
   * @param adapterConnection - The underlying driver connection, obtained from the client's pool.
   * @param options - Per-acquisition connection options (e.g. `autoCommit`).
   */
  constructor(
    /** The `SqbClient` this connection was acquired from. */
    public readonly client: SqbClient,
    adapterConnection: Adapter.Connection,
    options?: ConnectionOptions,
  ) {
    super();
    this._intlcon = adapterConnection;
    this._options = options || {};
  }

  /**
   * The session identifier the driver gives this connection, or `undefined`
   * after the connection is released.
   */
  get sessionId(): string {
    return this._intlcon && this._intlcon.sessionId;
  }

  /**
   * Returns the driver's own connection object behind this connection, for
   * driver features SQB does not cover, such as `copyFromRows()` of
   * `postgrejs`. Returns `undefined` after the connection is released, or
   * when the adapter does not expose one.
   *
   * It is the connection SQB runs its queries on, so work done through it
   * takes part in the open transaction. What it is depends on the adapter:
   * a `postgrejs` `Connection`, a `mysql2/promise` `Connection`, a `mariadb`
   * `Connection`, an `oracledb` `Connection`, a `node:sqlite` `DatabaseSync`,
   * or for `mssql` the open `Transaction`, else the connection's
   * `ConnectionPool`.
   *
   * `T` is not checked: pass the type of the driver you use. Calls made on
   * the driver connection bypass SQB's task queue, so do not run them while
   * an `execute()` on this connection is in progress. Start and end
   * transactions with this class's `startTransaction()`, `commit()` and
   * `rollback()`, so `inTransaction` stays correct.
   *
   * @example
   * ```ts
   * import type { Connection } from 'postgrejs';
   *
   * const connection = await client.acquire();
   * try {
   *   await connection.startTransaction();
   *   await connection
   *     .getDriverConnection<Connection>()!
   *     .copyFromRows('staging', rows);
   *   await connection.commit();
   * } finally {
   *   await connection.release();
   * }
   * ```
   */
  getDriverConnection<T = unknown>(): T | undefined {
    return this._intlcon?.driverConnection as T | undefined;
  }

  /**
   * The current reference count. The connection goes back to the pool
   * when it reaches 0.
   */
  get refCount(): number {
    return this._refCount;
  }

  /**
   * `true` while a transaction is open on this connection. Asks the driver
   * when it can tell, otherwise uses the state kept by this class.
   */
  get inTransaction(): boolean {
    if (this._intlcon && typeof this._intlcon.getInTransaction === 'function') {
      this._inTransaction = this._intlcon.getInTransaction();
    }
    return this._inTransaction;
  }

  /**
   * Adds one to the reference count, so the connection stays out of the
   * pool until a matching `release()`. Emits `retain`.
   */
  retain(): void {
    this._refCount++;
    debug('[%s] retain | refCount: %s', this.sessionId, this._refCount);
    this.emit('retain', this._refCount);
  }

  /**
   * Removes one from the reference count and emits `release`. When the
   * count reaches 0, the connection is closed and goes back to the pool.
   *
   * @returns `true` if the connection was returned to the pool by this call,
   * or was already released.
   */
  release(): boolean {
    if (!this._intlcon) return true;
    const ref = --this._refCount;
    this.emit('release', this._refCount);
    debug('[%s] release | refCount: %s', this.sessionId, ref);
    if (!ref) {
      this.close().catch(() => 0);
      return true;
    }
    return false;
  }

  /**
   * Returns the connection to the pool now, whatever the reference count.
   * Emits `close` first, which also closes any cursor still open on it.
   * Does nothing if the connection is already released.
   */
  async close(): Promise<void> {
    if (!this._intlcon) return;
    // Capture and clear _intlcon synchronously (before the first await) so
    // that an overlapping close() call sees it already cleared instead of
    // both calls passing the guard and releasing the same connection twice.
    const intlcon = this._intlcon;
    this._intlcon = undefined;
    try {
      await this.emitAsyncSerial('close');
    } finally {
      // A failing listener must not keep the connection out of the pool.
      this.client.pool.release(intlcon, (e: any) => {
        if (e) this.client.emit('error', e);
      });
      debug('[%s] closed', intlcon.sessionId);
    }
  }

  /**
   * Runs one query or statement on this connection. Emits `execute`
   * before the query is sent.
   *
   * @param query - A raw SQL string, or a `@sqb/builder` query.
   * @param options - Execution options (params, `cursor`, `autoCommit`, and so on). An option you leave out comes from the connection options, then `ClientDefaults`.
   * @returns A {@link QueryResult}. It has `rows` for a query that returns rows, `cursor` instead when `options.cursor` is true, and `rowsAffected` when the driver reports it.
   * @throws Error If the connection has already been released.
   * @throws SQBError If preparing or running the query fails. The query, options and prepared request are attached. An `error` event is emitted first.
   *
   * @example
   * ```ts
   * import { Select } from '@sqb/builder';
   *
   * const result = await connection.execute(Select().from('customers'), {
   *   fetchRows: 200,
   * });
   * ```
   */
  async execute(
    query: string | Query,
    options?: QueryExecuteOptions,
  ): Promise<QueryResult> {
    if (!this._intlcon)
      throw new Error(`Can't execute query, because connection is released`);
    try {
      return await this._tasks
        .enqueue(() => this._execute(query, options))
        .toPromise();
    } catch (err: any) {
      if (err.stack)
        err.stack = err.stack
          .split('\n')
          .filter(
            (line: string) =>
              !(
                line.includes('/power-tasks/') ||
                line.includes(':internal') ||
                line.includes('Task._executeFn') ||
                line.includes('SqbConnection._')
              ),
          )
          .join('\n');
      throw err;
    }
  }

  /**
   * Creates a {@link Repository} for an `@Entity` class that runs every
   * query on this connection, so it shares this connection's transaction.
   *
   * @param entity - An `@Entity` class.
   * @param opts - `schema` sets the schema the repository's queries run against.
   * @returns A new repository.
   * @throws Error If `entity` is a class without `@Entity` metadata.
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
      ctor = this.client.getEntity<T>(entity);
      if (!ctor) throw new Error(`Repository "${entity}" is not registered`);
    } else ctor = entity;
    const entityDef = EntityMetadata.get(ctor);
    if (!entityDef)
      throw new Error(`You must provide an @Entity annotated constructor`);
    return new Repository<T>(entityDef, this, opts?.schema);
  }

  /**
   * Reads the active schema (search path) of this connection.
   *
   * @returns The schema name.
   * @throws Error If the connection has been released, or the adapter does not support schemas.
   */
  async getSchema(): Promise<string> {
    assert.ok(
      this._intlcon,
      `Can't get schema, because connection is released`,
    );
    assert.ok(
      this._intlcon.getSchema,
      `${this.client.dialect} adapter does not have schema support`,
    );
    return await this._intlcon.getSchema();
  }

  /**
   * Changes the active schema (search path) of this connection.
   *
   * @param schema - The schema name.
   * @throws Error If the connection has been released, or the adapter does not support schemas.
   */
  async setSchema(schema: string): Promise<void> {
    assert.ok(
      this._intlcon,
      `Can't set schema, because connection is released`,
    );
    assert.ok(
      this._intlcon.setSchema,
      `${this.client.dialect} adapter does not have schema support`,
    );
    await this._intlcon.setSchema(schema);
  }

  /**
   * Prepares and runs one query against the driver, normalizing the raw
   * {@link Adapter.Response} into a {@link QueryResult} (wrapping fields,
   * normalizing rows, and building a {@link Cursor} in cursor mode). Wraps
   * any failure into an {@link SQBError} and emits `'error'` before
   * rethrowing. Not intended to be called directly - use `execute()`.
   */
  protected async _execute(
    query: string | Query,
    options?: QueryExecuteOptions,
  ): Promise<any> {
    assert.ok(
      this._intlcon,
      `Can't execute query, because connection is released`,
    );
    const intlcon = this._intlcon;
    this.retain();
    let request: QueryRequest | undefined;
    try {
      const startTime = Date.now();
      request = this._prepareQueryRequest(query, options);
      debug('[%s] execute | %o', this.sessionId, request);
      this.emit('execute', request);

      // Call execute hooks
      if (request.executeHooks) {
        for (const fn of request.executeHooks) {
          await fn(this, request);
        }
      }

      const response = await intlcon.execute(request);
      if (!response)
        throw new Error('Database adapter returned an empty response');

      const result: QueryResult = {
        executeTime: Date.now() - startTime,
      };

      if (request.showSql) result.query = request;

      if (response.rows || response.cursor) {
        if (!response.fields)
          throw new Error('Adapter did not returned fields info');
        if (!response.rowType)
          throw new Error('Adapter did not returned rowType');
        result.fields = wrapAdapterFields(response.fields, request.fieldNaming);
        result.rowType = response.rowType;

        if (response.rows) {
          result.rows = request.objectRows
            ? normalizeRowsToObjectRows(
                result.fields,
                response.rowType,
                response.rows,
                request,
              )
            : normalizeRowsToArrayRows(
                result.fields,
                response.rowType,
                response.rows,
                request,
              );
          callFetchHooks(result.rows, request);
        } else if (response.cursor) {
          const cursor = (result.cursor = new Cursor(
            this,
            result.fields,
            response.cursor,
            request,
          ));
          const hook = () => cursor.close();
          cursor.once('close', () => this.off('close', hook));
          this.on('close', hook);
        }
      }

      if (response.rowsAffected != null)
        result.rowsAffected = response.rowsAffected;

      return result;
    } catch (e: any) {
      const error = new SQBError(e.message, e);
      error.query = query;
      error.queryOptions = options;
      error.request = request;
      this.emit('error', error);
      throw error;
    } finally {
      this.release();
    }
  }

  /**
   * Starts a transaction on this connection and emits `start-transaction`.
   * While it is open, `autoCommit` is ignored.
   *
   * @throws Error If the connection has already been released.
   */
  async startTransaction(): Promise<void> {
    if (!this._intlcon)
      throw new Error(
        'Can not call startTransaction() on a released connection',
      );
    await this._intlcon.startTransaction();
    this._inTransaction = true;
    this.emit('start-transaction');
  }

  /**
   * Commits the open transaction and emits `commit`.
   *
   * @throws Error If the connection has already been released.
   */
  async commit(): Promise<void> {
    if (!this._intlcon)
      throw new Error('Can not call commit() on a released connection');
    await this._intlcon.commit();
    this._inTransaction = false;
    this.emit('commit');
  }

  /**
   * Rolls back the open transaction and emits `rollback`.
   *
   * @throws Error If the connection has already been released.
   */
  async rollback(): Promise<void> {
    if (!this._intlcon)
      throw new Error('Can not call rollback() on a released connection');
    await this._intlcon.rollback();
    this._inTransaction = false;
    this.emit('rollback');
  }

  /**
   * Creates a savepoint in the open transaction, and starts a transaction
   * first if none is open. Emits `set-savepoint`.
   *
   * @param savepoint - The savepoint name.
   * @throws Error If the connection has already been released, or the adapter does not support savepoints.
   */
  async setSavepoint(savepoint: string): Promise<void> {
    if (!this._intlcon)
      throw new Error('Can not call setSavepoint() on a released connection');
    if (typeof this._intlcon.setSavepoint !== 'function') {
      throw new Error(
        this.client.driver + ' does not support setSavepoint method',
      );
    }
    if (!this.inTransaction) await this.startTransaction();
    await this._intlcon.setSavepoint(savepoint);
    this.emit('set-savepoint');
  }

  /**
   * Releases (discards) a savepoint and emits `release-savepoint`.
   *
   * @param savepoint - The savepoint name.
   * @throws Error If the connection has already been released, or the adapter does not support savepoints.
   */
  async releaseSavepoint(savepoint: string): Promise<void> {
    if (!this._intlcon)
      throw new Error(
        'Can not call releaseSavepoint() on a released connection',
      );
    if (typeof this._intlcon.releaseSavepoint !== 'function') {
      throw new Error(
        this.client.driver + ' does not support releaseSavepoint method',
      );
    }
    await this._intlcon.releaseSavepoint(savepoint);
    this.emit('release-savepoint');
  }

  /**
   * Rolls back to a savepoint without ending the transaction, and emits
   * `rollback-savepoint`.
   *
   * @param savepoint - The savepoint name.
   * @throws Error If the connection has already been released, or the adapter does not support savepoints.
   */
  async rollbackSavepoint(savepoint: string): Promise<void> {
    if (!this._intlcon)
      throw new Error(
        'Can not call rollbackSavepoint() on a released connection',
      );
    if (typeof this._intlcon.rollbackSavepoint !== 'function') {
      throw new Error(
        this.client.driver + ' does not support rollbackSavepoint method',
      );
    }
    await this._intlcon.rollbackSavepoint(savepoint);
    this.emit('rollback-savepoint');
  }

  /**
   * Checks that the connection still works, by calling the driver's test.
   *
   * @throws Error If the connection has already been released, or the driver's test fails.
   */
  async test(): Promise<void> {
    if (!this._intlcon)
      throw new Error('Can not call test() on a released connection');
    await this._intlcon.test();
  }

  /**
   * Builds the {@link QueryRequest} passed to the driver: resolves every
   * option against its call-level/connection-level/client-level default (in
   * that priority order), and - for a `@sqb/builder` query - calls
   * `generate()` for the target dialect and captures its `'execute'`/
   * `'fetch'` event listeners as hooks.
   *
   * @throws Error If the connection has already been released, or no SQL resulted from `query`/`options`.
   */
  private _prepareQueryRequest(
    query: string | Query,
    options: QueryExecuteOptions = {},
  ): QueryRequest {
    if (!this._intlcon) throw new Error('Session released');
    const defaults = this.client.defaults;

    const request: QueryRequest = {
      dialect: this.client.dialect,
      sql: '',
      autoCommit: this.inTransaction
        ? false
        : coerceToBoolean(
            coalesce(
              options.autoCommit,
              this._options?.autoCommit,
              defaults.autoCommit,
            ),
            true,
          ),
      cursor: coerceToBoolean(coalesce(options.cursor, defaults.cursor), false),
      objectRows: coerceToBoolean(
        coalesce(options.objectRows, defaults.objectRows),
        true,
      ),
      ignoreNulls: coerceToBoolean(
        coalesce(options.ignoreNulls, defaults.ignoreNulls),
        false,
      ),
      // No default here: a plain execute returns every row unless a limit
      // is set, and a cursor falls back to its own prefetch batch size.
      fetchRows: coerceToInt(coalesce(options.fetchRows, defaults.fetchRows)),
      fieldNaming: coalesce(
        options.namingStrategy,
        defaults.fieldNaming,
      ) as FieldNaming,
      transform: coalesce(options.transform, defaults.transform),
      showSql: coerceToBoolean(
        coalesce(options.showSql, defaults.showSql),
        false,
      ),
      prettyPrint: coerceToBoolean(
        coalesce(options.prettyPrint, defaults.prettyPrint),
        false,
      ),
      action: coerceToString(options.action),
      fetchAsString: options.fetchAsString,
    };
    request.ignoreNulls = request.ignoreNulls && request.objectRows;

    if (isQuery(query)) {
      if (this._intlcon.onGenerateQuery)
        this._intlcon.onGenerateQuery(request, query);
      const q = query.generate({
        dialect: request.dialect,
        dialectVersion: request.dialectVersion,
        params: options.params,
        strictParams: true,
        prettyPrint: request.prettyPrint,
      });
      request.sql = q.sql;
      request.params = q.params;
      request.paramOptions = q.paramOptions;
      if (q.returningFields) request.returningFields = q.returningFields;
      if (query.listenerCount('execute'))
        request.executeHooks = query.listeners(
          'execute',
        ) as ExecuteHookFunction[];
      if (query.listenerCount('fetch'))
        request.fetchHooks = query.listeners('fetch') as FetchFunction[];
    } else {
      // noinspection SuspiciousTypeOfGuard
      if (typeof query === 'string') {
        request.normalizeNamedParams = true;
        request.sql = query;
        request.params = options.params;
      }
    }
    // @ts-ignore
    if (!request.sql) throw new Error('No sql given');
    return request;
  }
}
