import { type Adapter, DataType, type QueryRequest } from '@sqb/connect';
import { tokenize } from 'fast-tokenizer';
import {
  BindParam,
  Connection,
  ConnectionState,
  DataTypeOIDs,
  type FieldInfo,
  type OID,
  type QueryOptions,
} from 'postgrejs';
import { PgCursor } from './pg-cursor.js';

/* Maps SQB's portable DataType enum to the `postgrejs` driver's scalar and
   array OIDs (`[scalarOID, arrayOID]`), used to bind a parameter as its
   intended PostgreSQL type rather than relying on the driver's own type
   inference. */
const SqbDataTypToOIDMap = {
  [DataType.BOOL]: [DataTypeOIDs.bool, DataTypeOIDs._bool],
  [DataType.CHAR]: [DataTypeOIDs.char, DataTypeOIDs._char],
  [DataType.VARCHAR]: [DataTypeOIDs.varchar, DataTypeOIDs._varchar],
  [DataType.SMALLINT]: [DataTypeOIDs.int2, DataTypeOIDs._int2],
  [DataType.INTEGER]: [DataTypeOIDs.int4, DataTypeOIDs._int4],
  [DataType.BIGINT]: [DataTypeOIDs.int8, DataTypeOIDs._int8],
  [DataType.FLOAT]: [DataTypeOIDs.float4, DataTypeOIDs._float4],
  [DataType.DOUBLE]: [DataTypeOIDs.float8, DataTypeOIDs._float8],
  [DataType.NUMBER]: [DataTypeOIDs.float8, DataTypeOIDs._float8],
  [DataType.DATE]: [DataTypeOIDs.date, DataTypeOIDs._date],
  [DataType.TIMESTAMP]: [DataTypeOIDs.timestamp, DataTypeOIDs._timestamp],
  [DataType.TIMESTAMPTZ]: [DataTypeOIDs.timestamptz, DataTypeOIDs._timestamptz],
  [DataType.TIME]: [DataTypeOIDs.time, DataTypeOIDs._time],
  [DataType.BINARY]: [DataTypeOIDs.bytea, DataTypeOIDs._bytea],
  [DataType.TEXT]: [DataTypeOIDs.text, DataTypeOIDs._text],
  [DataType.GUID]: [DataTypeOIDs.uuid, DataTypeOIDs._uuid],
  // Declared, so that an array value of a (non-array) JSON column is sent
  // as one JSON document, not left to the driver to infer a `json[]`.
  [DataType.JSON]: [DataTypeOIDs.json, DataTypeOIDs._json],
};

/* Matches a whole tokenized `:name` parameter reference (with any leading
   whitespace preserved), used by `PgConnection._normalizeNamedParams`. */
const NAMED_PARAM_PATTERN = /^( *):([a-zA-Z_]\w*)$/;

/**
 * The {@link Adapter.Connection} that {@link PgAdapter.connect} returns. It
 * wraps one `postgrejs` `Connection`, runs SQB's query requests on it and
 * returns the results in SQB's shape. It supports savepoints and switches
 * schemas through `search_path`. You get it from `SqbClient`; you do not
 * create it yourself.
 */
export class PgConnection implements Adapter.Connection {
  private intlcon?: Connection;

  /** @internal */
  constructor(conn: Connection) {
    this.intlcon = conn;
  }

  /** The `postgrejs` `Connection` this wraps, or `undefined` once closed. */
  get driverConnection(): Connection | undefined {
    return this.intlcon;
  }

  /** The backend process ID of the session, or `undefined` once closed. */
  get sessionId(): any {
    return this.intlcon && this.intlcon.processID;
  }

  /** Closes the underlying `postgrejs` connection. A no-op if already closed. */
  async close() {
    if (!this.intlcon) return;
    await this.intlcon.close(0);
    this.intlcon = undefined;
  }

  /** Rolls back any open transaction, readying the connection to be pooled/reused. */
  async reset() {
    return this.rollback();
  }

  /**
   * Begins a transaction.
   *
   * @throws Error If the connection is closed.
   */
  async startTransaction(): Promise<void> {
    if (!this.intlcon)
      throw new Error('Can not start transaction for a closed db session');
    await this.intlcon.startTransaction();
  }

  /**
   * Commits the current transaction.
   *
   * @throws Error If the connection is closed.
   */
  async commit(): Promise<void> {
    if (!this.intlcon)
      throw new Error('Can not commit transaction for a closed db session');
    await this.intlcon.commit();
  }

  /** Rolls back the current transaction. A no-op if the connection is already closed. */
  async rollback(): Promise<void> {
    if (!this.intlcon) return;
    await this.intlcon.rollback();
  }

  /**
   * Creates a named savepoint in the current transaction.
   *
   * @param savepoint - The savepoint name.
   * @throws Error If the connection is closed.
   */
  async setSavepoint(savepoint: string): Promise<void> {
    if (!this.intlcon)
      throw new Error('Can not set savepoint for a closed db session');
    return this.intlcon.savepoint(savepoint);
  }

  /**
   * Releases a savepoint without rolling back to it.
   *
   * @param savepoint - The savepoint name.
   * @throws Error If the connection is closed.
   */
  async releaseSavepoint(savepoint: string): Promise<void> {
    if (!this.intlcon)
      throw new Error('Can not release savepoint for a closed db session');
    return this.intlcon.releaseSavepoint(savepoint);
  }

  /**
   * Rolls the current transaction back to a savepoint.
   *
   * @param savepoint - The savepoint name.
   * @throws Error If the connection is closed.
   */
  async rollbackSavepoint(savepoint: string): Promise<void> {
    if (!this.intlcon)
      throw new Error(
        'Can not rollback to a savepoint for a closed db session',
      );
    return this.intlcon.rollbackToSavepoint(savepoint);
  }

  /** Whether a transaction is open, as the driver reports it. `false` once closed. */
  getInTransaction(): boolean {
    return !!(this.intlcon && this.intlcon.inTransaction);
  }

  /** Whether the driver still has the connection open. Sends nothing to the server. */
  isAlive(): boolean {
    return this.intlcon?.state === ConnectionState.READY;
  }

  /**
   * Checks the connection by running `select 1`.
   *
   * @throws Error If the connection is closed.
   */
  async test(): Promise<void> {
    if (!this.intlcon) throw new Error('DB session is closed');
    await this.intlcon.query('select 1');
  }

  /**
   * Reads the session's schema search path with `SHOW search_path`.
   *
   * @returns The search path, or an empty string if the server returns none.
   * @throws Error If the connection is closed.
   */
  async getSchema(): Promise<string> {
    if (!this.intlcon) throw new Error('DB session is closed');
    const r = await this.intlcon.query('SHOW search_path');
    if (r && r.rows && r.rows[0]) return (r.rows as any)[0][0] as string;
    return '';
  }

  /**
   * Sets the session's schema search path with `SET search_path TO`.
   *
   * @param schema - The search path. It is written into the SQL as given.
   * @throws Error If the connection is closed.
   */
  async setSchema(schema: string): Promise<void> {
    if (!this.intlcon)
      throw new Error('Can not set schema of a closed db session');
    await this.intlcon.execute('SET search_path TO ' + schema);
  }

  /** Sets `request.dialectVersion` to the server's `server_version`, so the dialect can see which PostgreSQL version it writes for. */
  onGenerateQuery(request: QueryRequest): void {
    if (this.intlcon) {
      request.dialectVersion = this.intlcon.sessionParameters['server_version'];
    }
  }

  /**
   * Runs one query.
   *
   * When `request.normalizeNamedParams` is set, `:name` placeholders are
   * first rewritten to `$1, $2, ...`. A parameter whose options name a
   * `DataType` is bound with the matching PostgreSQL type (or its array
   * type); other parameters are left to the driver. `fetchAsString` is
   * passed to the driver the same way. In cursor mode the result holds a
   * {@link PgCursor}.
   *
   * @param request - The query request.
   * @returns The rows, fields, cursor or affected row count.
   * @throws Error If the connection is closed, or whatever the driver throws.
   */
  async execute(request: QueryRequest): Promise<Adapter.Response> {
    if (!this.intlcon)
      throw new Error('Can not execute query with a closed db session');
    if (request.normalizeNamedParams) this._normalizeNamedParams(request);

    const params = request.params?.map((v, i) => {
      const paramOpts = Array.isArray(request.paramOptions)
        ? request.paramOptions[i]
        : undefined;
      if (v != null && paramOpts && paramOpts.dataType) {
        const oid =
          SqbDataTypToOIDMap[paramOpts.dataType]?.[paramOpts.isArray ? 1 : 0];
        if (oid) return new BindParam(oid, v);
      }
      return v;
    });

    const opts: QueryOptions = {
      autoCommit: request.autoCommit,
      params,
      cursor: request.cursor,
      fetchCount: request.fetchRows,
      objectRows: request.objectRows,
    };
    if (request.fetchAsString) {
      const items = request.fetchAsString.reduce<OID[]>((a, v) => {
        const oid = SqbDataTypToOIDMap[v]?.[0];
        if (oid) a.push(oid);
        return a;
      }, []);
      if (items.length) opts.fetchAsString = items;
    }
    const resp = await this.intlcon.query(request.sql, opts);
    const out: Adapter.Response = {};
    if (resp.fields) out.fields = this._convertFields(resp.fields);
    if (resp.rows) out.rows = resp.rows;
    if (resp.cursor) out.cursor = PgCursor.create(resp.cursor, this.intlcon);
    if (resp.rowType)
      out.rowType = resp.rowType === 'array' ? 'array' : 'object';
    if (resp.rowsAffected) out.rowsAffected = resp.rowsAffected;
    return out;
  }

  /**
   * Converts the driver's field list into SQB's field shape.
   *
   * @param fields - The fields `postgrejs` returned.
   * @returns One {@link Adapter.Field} per field.
   * @internal
   */
  _convertFields(fields: FieldInfo[]) {
    const result: any[] = [];
    for (let i = 0; i < fields.length; i++) {
      const v = fields[i];
      const o: Adapter.Field = {
        fieldName: v.fieldName,
        dataType: v.dataTypeName,
        elementDataType: v.elementDataTypeName,
        jsType: v.jsType,
        isArray: v.isArray,
        _inf: v,
      };
      result.push(o);
    }
    return result;
  }

  /**
   * Rewrites `:name` placeholders in `request.sql` to `$1, $2, ...`, in place,
   * and turns `request.params` into a positional array in the same order.
   *
   * Text inside quotes and `::type` casts is left alone. A name used twice
   * gets one position.
   *
   * @param request - The request to rewrite.
   * @throws Error If the SQL has a named parameter and `request.params` is not
   *   a plain key/value object.
   * @internal
   */
  /* Quote-aware tokenizer rather than a regex, so a `:name` inside a string or
     quoted identifier is not taken for a parameter; a `::type` cast tokenizes
     as a lone `:` followed by a `:name`-shaped token - see the inline comment
     on `prevToken`. */
  _normalizeNamedParams(request: QueryRequest) {
    const tokenizer = tokenize(request.sql, {
      brackets: false,
      delimiters: undefined,
      quotes: true,
      keepBrackets: true,
      keepQuotes: true,
      keepDelimiters: true,
      emptyTokens: true,
    });
    let token: string | null;
    let out = '';
    let namedParams: Map<string, any> | undefined;
    let params = request.params;
    // Tracks the previous raw token so a "::" type-cast can be recognized:
    // the tokenizer splits it into a lone ":" token followed by a ":name"
    // token, which looks exactly like a named param unless we know the
    // ":" right before it isn't part of a legitimate delimiter. quotes:true
    // hands back an entire string/quoted-identifier literal as one token
    // (e.g. "'literal :notparam text'"), so a ":name" occurring inside one
    // never matches NAMED_PARAM_PATTERN at all - the tokenizer always
    // isolates a genuine ":name" reference as its own token (only ever
    // preceded by whitespace merged into the same token), so there's
    // nothing else in the token to rule it out with.
    let prevToken = '';
    while ((token = tokenizer.next()) != null) {
      const m = NAMED_PARAM_PATTERN.exec(token);
      if (m && prevToken !== ':') {
        const [, leading, k] = m;
        if (!namedParams) {
          if (typeof params !== 'object' || Array.isArray(params))
            throw new Error('"params" should be an key, value object');
          namedParams = new Map();
        }
        // Register the param (even if it has no matching value) as soon as
        // it's first seen, so its index is reserved right away - deferring
        // registration until a value is found let a later, unrelated param
        // silently reuse the same index instead.
        let entry = namedParams.get(k);
        if (!entry) {
          entry = { index: namedParams.size + 1, value: params[k] };
          namedParams.set(k, entry);
        }
        token = leading + `$${entry.index}`;
      }
      const trimmed = token.trim();
      if (trimmed) prevToken = trimmed;
      out += token;
    }
    if (namedParams) {
      params = Array.from(namedParams.values());
      params.sort((a, b) => a.index - b.index);
      request.params = params.map(x => x.value);
    }
    request.sql = out;
  }
}
