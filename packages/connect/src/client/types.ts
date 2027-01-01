import { DataType, type ParamOptions, type ReturningField } from '@sqb/builder';
import type { PoolConfiguration } from 'lightning-pool';
import type { Maybe } from 'ts-gems';
import type { Adapter } from './adapter.js';
import type { Cursor } from './cursor.js';
import type { FieldInfoMap } from './field-info-map.js';
import type { SqbConnection } from './sqb-connection.js';

export { DataType } from '@sqb/builder';

/** A listener registered on a `@sqb/builder` query's `'execute'` event, called just before the query is sent to the driver. */
export type ExecuteHookFunction = (
  connection: SqbConnection,
  request: QueryRequest,
) => Promise<void>;
/** A listener registered on a `@sqb/builder` query's `'fetch'` event, called once per row as rows are fetched (both non-cursor results and cursor batches). */
export type FetchFunction = (row: any, request: QueryRequest) => void;
/** Transforms a single field's value before it's returned to the caller (set via `QueryExecuteOptions.transform`/`ClientDefaults.transform`). */
export type ValueTransformFunction = (value: any, fieldInfo?: FieldInfo) => any;
/** A callback passed to `SqbClient.acquire(fn)`, receiving an auto-released connection for the duration of the call. */
export type TransactionFunction = (connection: SqbConnection) => Promise<any>;

/** Whether result rows are delivered as plain objects (`{ field: value }`) or arrays (values in column order). */
export type RowType = 'array' | 'object';
/**
 * How database field names are mapped to row keys and `FieldInfo.name`.
 * Set it in `QueryExecuteOptions.namingStrategy` or `ClientDefaults.fieldNaming`.
 *
 * - `'original'`: names are kept as the driver returns them (also the
 *   behavior when nothing is set).
 * - `'lowercase'` / `'uppercase'`: names are lower-cased / upper-cased.
 * - `'camelcase'` / `'pascalcase'`: names are converted to `camelCase` /
 *   `PascalCase`.
 * - A function: called once per field with its name; returns the new name.
 *   Returning a falsy value drops the field.
 *
 * @example
 * ```ts
 * const result = await client.execute(
 *   'select customer_id, first_name from customers',
 *   { namingStrategy: 'camelcase' },
 * );
 * // result.rows[0] -> { customerId: ..., firstName: ... }
 * ```
 */
export type FieldNaming =
  | 'original'
  | 'lowercase'
  | 'uppercase'
  | 'camelcase'
  | 'pascalcase'
  | ((fieldName: string) => Maybe<string>);
/** A single result row, keyed by field name. */
export type ObjectRow = Record<string, any>;
/** A single result row, as values in column order. */
export type ArrayRow = any[];
/** A result set of object rows. */
export type ObjectRowset = ObjectRow[];
/** A result set of array rows. */
export type ArrayRowset = ArrayRow[];

/**
 * Configuration passed to `new SqbClient(...)`. It names the database and
 * driver, and sets connection-pool options and default query behavior.
 *
 * One of `driver` or `dialect` is required. The adapter package for it must
 * be imported first (for example `import '@sqb/postgres'`), so it registers
 * itself.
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
 *   pool: { max: 20 },
 *   defaults: { fieldNaming: 'camelcase' },
 * });
 * ```
 */
export interface ClientConfiguration {
  /**
   * The SQL dialect (for example `'postgres'`). Used to find a registered
   * adapter when `driver` is not given.
   */
  dialect?: string;

  /**
   * The driver name of a registered adapter (for example `'postgrejs'`).
   * When given, it is used instead of `dialect` to find the adapter.
   */
  driver?: string;

  /**
   * A name for this client. Not used by `@sqb/connect` itself.
   */
  name?: string;

  /**
   * Database server address or URL.
   */
  host?: string;

  /**
   * Database server port.
   */
  port?: number;
  /**
   * Database username.
   */
  user?: string;

  /**
   * Database password.
   */
  password?: string;

  /**
   * Database name.
   */
  database?: string;

  /**
   * The schema each new connection uses.
   */

  schema?: string;

  /**
   * Extra options passed to the underlying driver as they are.
   */
  driverOptions?: any;

  /**
   * Connection pool options (`lightning-pool`). Defaults:
   * `acquireMaxRetries` 0, `acquireRetryWait` 2000,
   * `acquireTimeoutMillis` 0, `fifo` true, `houseKeepInterval` 1000,
   * `idleTimeoutMillis` 30000, `max` 10, `maxQueue` 1000, `min` 0,
   * `minIdle` 0, `validation` false.
   *
   * An idle connection that the driver knows is closed is always replaced
   * before it is handed out. `validation: true` also runs a test query on
   * each idle connection first, which finds a connection that was lost
   * without the driver noticing, at the cost of one round trip.
   */
  pool?: PoolConfiguration;

  /**
   * Default options for every query run through this client.
   */
  defaults?: ClientDefaults;
}

/**
 * Default query options for every connection acquired from a `SqbClient`.
 * Set them in `ClientConfiguration.defaults`. A value given to `execute()`
 * in `QueryExecuteOptions` overrides the default for that call.
 */
export interface ClientDefaults {
  /**
   * Commits each query right after it runs, when no transaction is open.
   * Inside a transaction this is always `false`.
   * Default: `true`.
   */
  autoCommit?: boolean;
  /**
   * Returns a {@link Cursor} in `QueryResult.cursor` instead of buffered rows.
   * Default: `false`.
   */
  cursor?: boolean;
  /**
   * Returns rows as objects (`true`) or as arrays in column order (`false`).
   * Default: `true`.
   */
  objectRows?: boolean;
  /**
   * How field names are mapped to row keys and `FieldInfo.name`.
   * Default: none, field names are kept as the driver returns them.
   */
  fieldNaming?: FieldNaming;
  /**
   * Fills `QueryResult.query` with the executed request (SQL, params, options).
   * Default: `false`.
   */
  showSql?: boolean;
  /**
   * Generates indented, multi-line SQL for `@sqb/builder` queries.
   * Default: `false`.
   */
  prettyPrint?: boolean;
  /**
   * Leaves fields whose value is `null` out of object rows.
   * Has no effect when `objectRows` is `false`.
   * Default: `false`.
   */
  ignoreNulls?: boolean;

  /**
   * In cursor mode, how many rows are prefetched at a time (default: 100).
   * In regular mode, the maximum number of rows returned. When not set (or 0),
   * all rows are returned.
   */
  fetchRows?: number;

  /**
   * Called for every field value of every row before the row is returned.
   * Default: none.
   */
  transform?: ValueTransformFunction;
}

/** Options passed to `SqbClient.acquire(...)` when obtaining a connection. */
export interface ConnectionOptions {
  /**
   * Commits each query right after it runs, when no transaction is open.
   * Overrides `ClientDefaults.autoCommit` for this connection; a
   * `QueryExecuteOptions.autoCommit` value overrides both.
   * Default: `ClientDefaults.autoCommit`, else `true`.
   */
  autoCommit?: boolean;
}

/** Options accepted by `SqbClient.execute(...)`/`SqbConnection.execute(...)`, controlling how one query is run. */
export interface QueryExecuteOptions {
  /**
   * Array of values or object that contains param/value pairs.
   */
  params?: Record<string, any> | any[];

  /**
   * Commits the query right after it runs. Ignored (always `false`) while a
   * transaction is open on the connection.
   * Default: the connection's `autoCommit`, then `ClientDefaults.autoCommit`, else `true`.
   */
  autoCommit?: boolean;

  /**
   * Returns a {@link Cursor} in `QueryResult.cursor` instead of buffered rows.
   * The cursor keeps its connection open until `cursor.close()` is called,
   * or until it reaches the end of the rows.
   * Default: `ClientDefaults.cursor`, else `false`.
   */
  cursor?: boolean;

  /**
   * Called for every field value of every row before the row is returned.
   * Default: `ClientDefaults.transform`.
   */
  transform?: ValueTransformFunction;

  /**
   * In cursor mode, how many rows are prefetched at a time (default: 100).
   * Prefetching cuts round-trips to the database. In regular mode, the
   * maximum number of rows returned. When not set (or 0), all rows are
   * returned. Default: `ClientDefaults.fetchRows`.
   */
  fetchRows?: number;

  /**
   * Leaves fields whose value is `null` out of object rows.
   * Has no effect when `objectRows` is `false`.
   * Default: `ClientDefaults.ignoreNulls`, else `false`.
   */
  ignoreNulls?: boolean;

  /**
   * How field names are mapped to row keys and `FieldInfo.name`.
   * Default: `ClientDefaults.fieldNaming`, else names are kept as returned.
   */
  namingStrategy?: FieldNaming;

  /**
   * Returns rows as objects (`true`) or as arrays in column order (`false`).
   * Applies to cursor rows too.
   * Default: `ClientDefaults.objectRows`, else `true`.
   */
  objectRows?: boolean;

  /**
   * Fills `QueryResult.query` with the executed request (SQL, params, options).
   * Default: `ClientDefaults.showSql`, else `false`.
   */
  showSql?: boolean;

  /**
   * Generates indented, multi-line SQL for a `@sqb/builder` query.
   * Has no effect on a raw SQL string.
   * Default: `ClientDefaults.prettyPrint`, else `false`.
   */
  prettyPrint?: boolean;

  /**
   * A free-form label for the query, copied to `QueryRequest.action`.
   * The Oracle adapter sets it as the session's action name; other
   * adapters ignore it.
   */
  action?: string;

  /**
   * Data types the adapter should return as strings instead of converting
   * them (for example `DataType.DATE`). Support depends on the adapter:
   * see its `features.fetchAsString`.
   */
  fetchAsString?: DataType[];
}

/** The result of executing a query via `SqbClient.execute(...)`/`SqbConnection.execute(...)`. */
export interface QueryResult {
  /** Wall-clock time the query took to execute, in milliseconds. */
  executeTime: number;
  /** Column metadata, present whenever the query produced a result set. */
  fields?: FieldInfoMap;
  /** Result rows, present for a non-cursor query that produced a result set (object or array rows, per `rowType`). */
  rows?: any;
  /**
   * The row shape the adapter returned (`'array'` or `'object'`), before
   * rows were converted. The shape of `rows` follows `objectRows` instead.
   */
  rowType?: RowType;
  /** The prepared request that was executed, present only when `QueryExecuteOptions.showSql` was set. */
  query?: QueryRequest;
  /**
   * Never filled in.
   *
   * @deprecated Read returned values from `rows`. Will be removed in 7.0.0.
   */
  returns?: any;
  /** Number of rows affected by an INSERT/UPDATE/DELETE. */
  rowsAffected?: number;
  /** A cursor for streaming the result set, present when the query was executed with `{ cursor: true }`. */
  cursor?: Cursor;
}

/** Column metadata for one field of a result set, after naming-strategy/index normalization has been applied to the driver's raw {@link Adapter.Field}. */
export type FieldInfo = {
  /** Zero-based column index. */
  index: number;
  /** The field name after applying the configured `FieldNaming` strategy (may differ from `fieldName`). */
  name: string;
} & Adapter.Field;

/**
 * The fully-prepared, dialect-specific form of a query, built by
 * `SqbConnection` from a `QueryExecuteOptions` call and passed to
 * `Adapter.Connection.execute(...)`. Combines the generated SQL with every
 * resolved execution option.
 */
export interface QueryRequest {
  /** The dialect this SQL was generated for. */
  dialect?: string;
  /** The database server version, when the adapter sets it before the SQL is generated. */
  dialectVersion?: string;
  /** The SQL text to execute. */
  sql: string;
  /** Bind parameter values for `sql`. */
  params?: any;
  /** Per-parameter type/array metadata, in the same shape (object or array) as `params`. */
  paramOptions?: Record<string, ParamOptions> | ParamOptions[];
  /** When true, tells the adapter to normalize `:name`-style named parameters in `sql` (set for raw SQL string queries, not `@sqb/builder` queries, which resolve their own parameters). */
  normalizeNamedParams?: boolean;
  /** The columns requested via `.returning(...)`, if any, with their optional aliases. */
  returningFields?: ReturningField[];
  /** The resolved `QueryExecuteOptions.autoCommit`; always `false` inside a transaction. */
  autoCommit?: boolean;
  /** The resolved `QueryExecuteOptions.cursor`. */
  cursor?: boolean;
  /** The resolved `QueryExecuteOptions.objectRows`. */
  objectRows?: boolean;
  /** The resolved `QueryExecuteOptions.ignoreNulls`; `false` when `objectRows` is `false`. */
  ignoreNulls?: boolean;
  /** The resolved `QueryExecuteOptions.fetchRows`. */
  fetchRows?: number;
  /** The resolved field naming (`QueryExecuteOptions.namingStrategy` or `ClientDefaults.fieldNaming`). */
  fieldNaming?: FieldNaming;
  /** The resolved `QueryExecuteOptions.transform`. */
  transform?: ValueTransformFunction;
  /** The resolved `QueryExecuteOptions.showSql`. */
  showSql?: boolean;
  /** The resolved `QueryExecuteOptions.prettyPrint`. */
  prettyPrint?: boolean;
  /** `QueryExecuteOptions.action`, as given. */
  action?: string;
  /** `QueryExecuteOptions.fetchAsString`, as given. */
  fetchAsString?: DataType[];
  /** Listeners from the query's `'execute'` event (only present for a `@sqb/builder` query, not a raw SQL string). */
  executeHooks?: ExecuteHookFunction[];
  /** Listeners from the query's `'fetch'` event (only present for a `@sqb/builder` query, not a raw SQL string). */
  fetchHooks?: FetchFunction[];
}
