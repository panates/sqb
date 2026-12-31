import type { Adapter, QueryRequest } from '@sqb/connect';
import assert from 'assert';
import oracledb from 'oracledb';
import { fetchTypeMap } from './constants.js';
import { OraCursor } from './ora-cursor.js';

/**
 * The {@link Adapter.Connection} that {@link OraAdapter.connect} returns. It
 * wraps one `oracledb` connection, runs SQB's query requests on it and
 * returns the results in SQB's shape. Oracle's `RETURNING ... INTO` needs
 * out-binds, so for an `INSERT` or `UPDATE` that asks for returned fields,
 * it reads the row back with a second `SELECT`. You get it from
 * `SqbClient`; you do not create it yourself.
 */
export class OraConnection implements Adapter.Connection {
  private intlcon?: oracledb.Connection;
  /**
   * The server version as a dotted string, for example `'19.3.0.0.0'`. It is
   * passed to the dialect as `dialectVersion`.
   */
  public serverVersion: string;
  private _inTransaction = false;

  /**
   * @param conn - The driver connection.
   * @param sessionId - The Oracle session ID (`SID`) of the connection.
   * @internal
   */
  constructor(
    conn: oracledb.Connection,
    /** The Oracle session ID (`SID`) of the connection. */
    public sessionId: string,
  ) {
    this.intlcon = conn;
    // oracleServerVersion is a single encoded number (a.b.c.d.e becomes
    // 100000000*a + 1000000*b + ...), not a dotted string - @sqb/oracle-dialect's
    // `ctx.dialectVersion.split('.')[0]` version check needs the dotted
    // oracleServerVersionString ("11.2.0.4.0") instead, or every server
    // (whose encoded number is always >= 12) would be misdetected as 12c+.
    this.serverVersion = conn.oracleServerVersionString;
  }

  /** The `oracledb` `Connection` this wraps, or `undefined` once closed. */
  get driverConnection(): oracledb.Connection | undefined {
    return this.intlcon;
  }

  /** Closes the underlying `oracledb` connection. */
  async close() {
    if (!this.intlcon) return;
    await this.intlcon.close();
    this.intlcon = undefined;
  }

  /** Rolls back any open transaction, readying the connection to be pooled/reused. */
  async reset() {
    return this.rollback();
  }

  /**
   * Marks a transaction as open. Oracle has no `BEGIN`: the first DML
   * statement starts a transaction. So no SQL is sent; only
   * {@link getInTransaction} changes.
   *
   * @throws Error If the connection is closed.
   */
  async startTransaction(): Promise<void> {
    assert.ok(
      this.intlcon,
      'Can not start transaction for a closed db session',
    );
    this._inTransaction = true;
  }

  /**
   * Commits the current transaction.
   *
   * @throws Error If the connection is closed.
   */
  async commit(): Promise<void> {
    assert.ok(
      this.intlcon,
      'Can not commit transaction for a closed db session',
    );
    await this.intlcon.commit();
    this._inTransaction = false;
  }

  /** Rolls back the current transaction. A no-op if the connection is already closed. */
  async rollback(): Promise<void> {
    if (!this.intlcon) return;
    await this.intlcon.rollback();
    this._inTransaction = false;
  }

  /** Whether the driver still has the connection open. Sends nothing to the server. */
  isAlive(): boolean {
    return !!this.intlcon?.isHealthy();
  }

  /**
   * Checks the connection by running `select 1 from dual`.
   *
   * @throws Error If the connection is closed.
   */
  async test(): Promise<void> {
    assert.ok(this.intlcon, 'DB session is closed');
    await this.intlcon.execute('select 1 from dual', [], {});
  }

  /**
   * Reads the session's current schema from
   * `SYS_CONTEXT('userenv', 'current_schema')`.
   *
   * @returns The schema name, or an empty string if the server returns none.
   * @throws Error If the connection is closed.
   */
  async getSchema(): Promise<string> {
    assert.ok(this.intlcon, 'DB session is closed');
    const r = await this.intlcon.execute(
      "select sys_context( 'userenv', 'current_schema' ) from dual",
      [],
      {
        autoCommit: true,
      },
    );
    if (r && r.rows && r.rows[0]) return (r.rows as any)[0][0] as string;
    return '';
  }

  /**
   * Sets the session's current schema with
   * `ALTER SESSION SET CURRENT_SCHEMA`.
   *
   * @param schema - The schema name. It is written into the SQL as given.
   * @throws Error If the connection is closed.
   */
  async setSchema(schema: string): Promise<void> {
    assert.ok(this.intlcon, 'Can not set schema of a closed db session');
    await this.intlcon.execute(
      'alter SESSION set CURRENT_SCHEMA = ' + schema,
      [],
      { autoCommit: true },
    );
  }

  /**
   * Whether {@link startTransaction} was called and no commit or rollback has
   * followed. Statements run with `autoCommit` off do not change it.
   */
  getInTransaction(): boolean {
    return this._inTransaction;
  }

  /** Sets `dialect: 'oracle'` and `dialectVersion` (the {@link serverVersion}) on the request, so the dialect picks the pagination form the server supports. */
  onGenerateQuery(prepared: QueryRequest): void {
    prepared.dialect = 'oracle';
    prepared.dialectVersion = this.serverVersion;
  }

  /**
   * Runs one query.
   *
   * For an `INSERT` or `UPDATE` with `returningFields` that changed exactly
   * one row, a second `SELECT` reads the fields back: an `INSERT` by the
   * row's `ROWID`, an `UPDATE` by its `WHERE` clause. `DELETE` returns no
   * rows. In cursor mode the result holds an {@link OraCursor}. The
   * `row$number` column that the dialect's `ROWNUM` pagination adds is
   * removed from the fields and the rows.
   *
   * @param request - The query request.
   * @returns The rows, fields, cursor or affected row count.
   * @throws Error If the connection is closed, or whatever the driver throws.
   */
  async execute(request: QueryRequest): Promise<Adapter.Response> {
    assert.ok(this.intlcon, 'Can not execute query with a closed db session');

    const oraOptions: oracledb.ExecuteOptions = {
      autoCommit: request.autoCommit,
      resultSet: request.cursor,
      outFormat: request.objectRows
        ? oracledb.OUT_FORMAT_OBJECT
        : oracledb.OUT_FORMAT_ARRAY,
    };
    if (request.fetchRows) {
      if (request.cursor) oraOptions.fetchArraySize = request.fetchRows;
      else oraOptions.maxRows = request.fetchRows;
    }

    const out: Adapter.Response = {};
    this.intlcon.action = request.action || '';
    let response = await this.intlcon.execute<any>(
      request.sql,
      request.params || [],
      oraOptions,
    );

    if (response.rowsAffected) out.rowsAffected = response.rowsAffected;

    if (out.rowsAffected === 1 && request.returningFields) {
      const m = request.sql.match(/\b(insert into|update)\b ("?\w+\.?\w+"?)/i);
      if (m) {
        const selectFields = request.returningFields.map(
          x => x.field + (x.alias ? ' as ' + x.alias : ''),
        );
        let sql = `select ${selectFields.join(',')} from ${m[2]}\n`;
        if (m[1].toLowerCase() === 'insert into') {
          sql += "where rowid='" + response.lastRowid + "'";
          // The same options as the statement itself, so the emulated
          // RETURNING answers in the row shape the request asked for. The
          // SQL has no placeholders, hence the empty bind array.
          response = await this.intlcon.execute(sql, [], oraOptions);
        }
        // Emulate update ... returning
        else if (m[1].toLowerCase() === 'update') {
          const m2 = request.sql.match(/\bwhere\b([\s\S]+)$/i);
          sql += m2 ? ' where ' + m2[1] : '';
          response = await this.intlcon.execute(
            sql,
            request.params || [],
            oraOptions,
          );
        }
      }
    }

    let fields;
    let rowNumberIdx = -1;
    let rowNumberName = '';
    if (response.metaData) {
      fields = out.fields = [];
      for (const [idx, v] of response.metaData.entries()) {
        if (v.name.toLowerCase() === 'row$number') {
          rowNumberIdx = idx;
          rowNumberName = v.name;
          continue;
        }
        // `fetchType` (or `dbType` when no fetch type is set) is a DbType
        // object; the map is keyed by its name.
        const fetchType = v.fetchType || v.dbType;
        const fetchTypeName =
          typeof fetchType === 'object' ? fetchType.name : undefined;
        const fieldInfo: Adapter.Field = {
          _inf: v,
          fieldName: v.name,
          dataType: v.dbTypeName || 'UNKNOWN',
          jsType: fetchTypeMap[fetchTypeName || oracledb.DB_TYPE_VARCHAR.name],
        };
        if (v.dbTypeName === 'CHAR') fieldInfo.fixedLength = true;
        // others
        if (v.byteSize) fieldInfo.size = v.byteSize;
        if (v.nullable) fieldInfo.nullable = v.nullable;
        if (v.precision) fieldInfo.precision = v.precision;
        fields.push(fieldInfo);
      }
    }

    if (response.rows) {
      out.rowType = request.objectRows ? 'object' : 'array';
      out.rows = response.rows;
      // remove row$number fields
      if (out.rows && rowNumberIdx >= 0) {
        for (const row of out.rows) {
          if (Array.isArray(row)) row.splice(rowNumberIdx, 1);
          else delete row[rowNumberName];
        }
      }
      return out;
    }
    if (response.resultSet) {
      out.rowType = request.objectRows ? 'object' : 'array';
      out.cursor = new OraCursor(response.resultSet, {
        rowType: request.objectRows ? 'object' : 'array',
        rowNumberIdx,
        rowNumberName,
      });
    }

    return out;
  }
}
