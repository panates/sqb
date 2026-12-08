import { isQuery, Query } from '@sqb/builder';
import assert from 'assert';
import _debug from 'debug';
import { TaskQueue } from 'power-tasks';
import {
  coalesce,
  coerceToBoolean,
  coerceToInt,
  coerceToString,
} from 'putil-varhelpers';
import { AsyncEventEmitter, TypedEventEmitterClass } from 'strict-typed-events';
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
 * A logical handle on one pooled {@link Adapter.Connection}, obtained via
 * `SqbClient.acquire()`/`SqbClient.execute()`. Adds reference counting
 * (`retain()`/`release()` - a query executed in cursor mode retains the
 * connection until its cursor is closed), transaction/savepoint control, and
 * query preparation (dialect selection, parameter/default resolution) on top
 * of the raw adapter connection.
 *
 * A connection starts with a reference count of 1; calling `release()`
 * without a matching `retain()` returns it to the pool immediately.
 */
export class SqbConnection extends TypedEventEmitterClass<SqbConnectionEvents>(
  AsyncEventEmitter,
) {
  private _intlcon?: Adapter.Connection;
  private readonly _tasks = new TaskQueue();
  private readonly _options?: ConnectionOptions;
  private _inTransaction: boolean = false;
  private _refCount = 1;

  /**
   * @param client - The `SqbClient` this connection was acquired from.
   * @param adapterConnection - The underlying driver connection, obtained from the client's pool.
   * @param options - Per-acquisition connection options (e.g. `autoCommit`).
   */
  constructor(
    public readonly client: SqbClient,
    adapterConnection: Adapter.Connection,
    options?: ConnectionOptions,
  ) {
    super();
    this._intlcon = adapterConnection;
    this._options = options || {};
  }

  /**
   * Returns session id
   */
  get sessionId(): string {
    return this._intlcon && this._intlcon.sessionId;
  }

  /**
   * Returns reference counter value
   */
  get refCount(): number {
    return this._refCount;
  }

  /**
   * Returns true if transaction started
   */
  get inTransaction(): boolean {
    if (this._intlcon && typeof this._intlcon.getInTransaction === 'function') {
      this._inTransaction = this._intlcon.getInTransaction();
    }
    return this._inTransaction;
  }

  /**
   * Increases internal reference counter to keep session alive
   */
  retain(): void {
    this._refCount++;
    debug('[%s] retain | refCount: %s', this.sessionId, this._refCount);
    this.emit('retain', this._refCount);
  }

  /**
   * Decreases the internal reference counter.
   * When reference count is 0, connection returns to the pool.
   * Returns true if connection released.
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
   * Immediately releases the connection.
   */
  async close(): Promise<void> {
    if (!this._intlcon) return;
    // Capture and clear _intlcon synchronously (before the first await) so
    // that an overlapping close() call sees it already cleared instead of
    // both calls passing the guard and releasing the same connection twice.
    const intlcon = this._intlcon;
    this._intlcon = undefined;
    await this.emitAsyncSerial('close');
    this.client.pool.release(intlcon, (e: any) => {
      if (e) this.client.emit('error', e);
    });
    debug('[%s] closed', intlcon.sessionId);
  }

  /**
   * Executes one query/statement on this connection.
   *
   * @param query - A raw SQL string, or a `@sqb/builder` query.
   * @param options - Execution options (params, `cursor`, `autoCommit`, etc.); unset options fall back to this connection's/the client's defaults.
   * @throws {@link Error} If the connection has already been released.
   * @throws {@link SQBError} If the driver reports an error - the query, options, and prepared request are attached for context.
   */
  async execute(
    query: string | Query,
    options?: QueryExecuteOptions,
  ): Promise<any> {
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
   * Creates a {@link Repository} for the given `@Entity`-decorated class,
   * pinned to this specific connection (so its queries share this
   * connection's transaction, if one is open).
   *
   * @param entity - An `@Entity`-decorated class, or the name of one registered on `this.client`.
   * @param opts - `schema` overrides the schema this repository's queries run against.
   * @throws {@link Error} If `entity` is a name that isn't registered, or resolves to a class without `@Entity` metadata.
   */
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
   * Reads the active schema/search-path for this connection.
   *
   * @throws {@link Error} If the connection has been released, or the driver doesn't support schema switching.
   */
  async getSchema(): Promise<string> {
    assert.ok(
      this._intlcon,
      `Can't set schema, because connection is released`,
    );
    assert.ok(
      this._intlcon.getSchema,
      `${this.client.dialect} adapter does have Schema support`,
    );
    return await this._intlcon.getSchema();
  }

  /**
   * Sets the active schema/search-path for this connection.
   *
   * @throws {@link Error} If the connection has been released, or the driver doesn't support schema switching.
   */
  async setSchema(schema: string): Promise<void> {
    assert.ok(
      this._intlcon,
      `Can't set schema, because connection is released`,
    );
    assert.ok(
      this._intlcon.setSchema,
      `${this.client.dialect} adapter does have Schema support`,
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
   * Begins a transaction on this connection.
   *
   * @throws {@link Error} If the connection has already been released.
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
   * Commits the current transaction.
   *
   * @throws {@link Error} If the connection has already been released.
   */
  async commit(): Promise<void> {
    if (!this._intlcon)
      throw new Error('Can not call commit() on a released connection');
    await this._intlcon.commit();
    this._inTransaction = false;
    this.emit('commit');
  }

  /**
   * Rolls back the current transaction.
   *
   * @throws {@link Error} If the connection has already been released.
   */
  async rollback(): Promise<void> {
    if (!this._intlcon)
      throw new Error('Can not call rollback() on a released connection');
    await this._intlcon.rollback();
    this._inTransaction = false;
    this.emit('rollback');
  }

  /**
   * Creates a savepoint within the current transaction, starting one first
   * if none is open yet.
   *
   * @throws {@link Error} If the connection has already been released, or the driver doesn't support savepoints.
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
   * Releases a previously created savepoint.
   *
   * @throws {@link Error} If the connection has already been released, or the driver doesn't support savepoints.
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
   * Rolls back to a previously created savepoint.
   *
   * @throws {@link Error} If the connection has already been released, or the driver doesn't support savepoints.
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
   * Validates that the connection is still usable.
   *
   * @throws {@link Error} If the connection has already been released.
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
   * @throws {@link Error} If the connection has already been released, or no SQL resulted from `query`/`options`.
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
