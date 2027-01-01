import { utcOffsetText } from '@sqb/builder';
import type { Adapter, QueryRequest } from '@sqb/connect';
import type { Connection as MysqlDriverConnection } from 'mysql2/promise';
import { MysqlCursor } from './mysql-cursor.js';

/** Maps the `mysql2` driver's numeric column type codes to SQB's portable `{ dataType, jsType }` pair. */
const typeCodeMap: Record<number, { dataType: string; jsType: string }> = {
  0: { dataType: 'DECIMAL', jsType: 'number' },
  1: { dataType: 'TINYINT', jsType: 'number' },
  2: { dataType: 'SMALLINT', jsType: 'number' },
  3: { dataType: 'INT', jsType: 'number' },
  4: { dataType: 'FLOAT', jsType: 'number' },
  5: { dataType: 'DOUBLE', jsType: 'number' },
  7: { dataType: 'TIMESTAMP', jsType: 'Date' },
  8: { dataType: 'BIGINT', jsType: 'number' },
  9: { dataType: 'MEDIUMINT', jsType: 'number' },
  10: { dataType: 'DATE', jsType: 'Date' },
  11: { dataType: 'TIME', jsType: 'string' },
  12: { dataType: 'DATETIME', jsType: 'Date' },
  13: { dataType: 'YEAR', jsType: 'number' },
  16: { dataType: 'BIT', jsType: 'Buffer' },
  245: { dataType: 'JSON', jsType: 'string' },
  246: { dataType: 'DECIMAL', jsType: 'number' },
  247: { dataType: 'ENUM', jsType: 'string' },
  248: { dataType: 'SET', jsType: 'string' },
  249: { dataType: 'TINYBLOB', jsType: 'Buffer' },
  250: { dataType: 'MEDIUMBLOB', jsType: 'Buffer' },
  251: { dataType: 'LONGBLOB', jsType: 'Buffer' },
  252: { dataType: 'BLOB', jsType: 'Buffer' },
  253: { dataType: 'VARCHAR', jsType: 'string' },
  254: { dataType: 'CHAR', jsType: 'string' },
  255: { dataType: 'GEOMETRY', jsType: 'Buffer' },
};

/*
 * Cache of table name to `AUTO_INCREMENT` column name, used to emulate
 * `INSERT ... RETURNING` (MySQL has no `ROWID`/rowid equivalent, so the PK
 * column name must be known to re-select the row that was just inserted).
 * Populated by `MysqlConnection._getAutoIncrementColumn`.
 */
const autoIncrementColumnCache = new Map<string, string>();

/**
 * The {@link Adapter.Connection} that {@link MysqlAdapter.connect} returns.
 * It wraps one `mysql2` connection, runs SQB's query requests on it and
 * returns the results in SQB's shape. MySQL has no `RETURNING`, so for an
 * `INSERT` or `UPDATE` that asks for returned fields, it reads the row back
 * with a second `SELECT`. You get it from `SqbClient`; you do not create it
 * yourself.
 */
export class MysqlConnection implements Adapter.Connection {
  private intlcon?: MysqlDriverConnection;
  private _inTransaction = false;
  private readonly _sessionTimeZone: string | false | undefined;
  private _appliedTimeZone?: string;
  private _noNamedZones = false;
  /** Fails the cursor query that is running, if there is one. */
  private _failCursor?: (error: Error) => void;

  /** @internal */
  constructor(
    conn: MysqlDriverConnection,
    sessionTimeZone?: string | false | undefined,
  ) {
    this.intlcon = conn;
    this._sessionTimeZone = sessionTimeZone;
  }

  /**
   * Sets the session's `time_zone` as `driverOptions.sessionTimeZone` asks.
   * {@link MysqlAdapter.connect} calls it once, and {@link reset} calls it
   * again. See {@link MysqlAdapter.connect} for the accepted values.
   *
   * Nothing is sent when the zone to set is the one already set. When the
   * server rejected the process's zone name, the current UTC offset is set
   * instead, and a later call sets it again if the offset has changed, for
   * example after a daylight-saving change.
   *
   * @throws Error If the connection is closed, or the server rejects a
   *   `sessionTimeZone` that was set explicitly.
   */
  async applySessionTimeZone(): Promise<void> {
    /* Why: a `Date` in SQB is a wall time, and both the dialect's literal and
       the driver's formatting of a bound parameter write a bare
       'YYYY-MM-DD HH:mm:ss' with no offset. MySQL reads such a value in the
       session's `time_zone` when it converts it for a `TIMESTAMP` column, so
       with the session anywhere other than the process's zone the stored
       instant moved by the difference - measured on MySQL 8.4 with
       `time_zone='+00:00'` and a `+02:00` process, a `Date` of
       `2026-07-15T09:05:22Z` was stored as epoch 1784113522 instead of
       1784106322. Reading back through the driver returned the original
       `Date`, so only things that compare by instant (`NOW()`, another
       service, a replica) saw it.

       Putting the offset in the literal (what @sqb/postgres-dialect does)
       cannot work here: an offset-carrying literal is *converted* into the
       session zone, so a `DATETIME` column would start moving instead.

       The zone is sent by name because a fixed offset is wrong for dates on
       the other side of a daylight-saving boundary. Only a server without
       time-zone tables (`mysql_tzinfo_to_sql`) gets the current offset. */
    if (this._sessionTimeZone === false) return;
    const named =
      this._sessionTimeZone ??
      (this._noNamedZones
        ? undefined
        : Intl.DateTimeFormat().resolvedOptions().timeZone);
    const tz = named ?? utcOffsetText(new Date());
    if (tz === this._appliedTimeZone) return;
    assertDefined(this.intlcon);
    try {
      await this.intlcon.query('set time_zone = :tz', { tz });
      this._appliedTimeZone = tz;
      return;
    } catch (e: any) {
      /* A name the caller chose is their decision, so the error is theirs to
         see. Our own guess failing means the server has no time-zone tables,
         and the offset is the best left. */
      if (this._sessionTimeZone !== undefined || named === undefined) throw e;
      this._noNamedZones = true;
    }
    const offset = utcOffsetText(new Date());
    await this.intlcon.query('set time_zone = :tz', { tz: offset });
    this._appliedTimeZone = offset;
  }

  /** The `mysql2/promise` `Connection` this wraps, or `undefined` once closed. */
  get driverConnection(): MysqlDriverConnection | undefined {
    return this.intlcon;
  }

  /** The server's thread ID for this connection, or `undefined` once closed. */
  get sessionId(): any {
    return (this.intlcon as any)?.connection?.threadId;
  }

  /** Closes the connection at once, without waiting for running commands. A no-op if already closed. */
  async close() {
    if (!this.intlcon) return;
    const conn = this.intlcon;
    this.intlcon = undefined;
    // destroy() (not end()) because a cursor's stream may not have been
    // fully consumed; end() waits for all in-flight commands to finish
    // and would hang in that case.
    conn.destroy();
    // The driver reports nothing for a connection closed from this side.
    this._failCursor?.(new Error('Connection closed'));
  }

  /**
   * Rolls back any open transaction so the pool can reuse the connection,
   * then calls {@link applySessionTimeZone}. That sends a statement only when
   * the connection uses the UTC offset fallback and the offset has changed.
   */
  async reset() {
    await this.rollback();
    await this.applySessionTimeZone();
  }

  /** Begins a transaction (`BEGIN`). */
  async startTransaction(): Promise<void> {
    assertDefined(this.intlcon);
    // MySQL implicitly commits any already-active transaction when BEGIN is
    // issued again, so no "already in transaction" guard is needed here.
    await this.intlcon.beginTransaction();
    this._inTransaction = true;
  }

  /** Commits the current transaction. */
  async commit(): Promise<void> {
    assertDefined(this.intlcon);
    // COMMIT outside of an active transaction is a no-op in MySQL.
    await this.intlcon.commit();
    this._inTransaction = false;
  }

  /** Rolls back the current transaction. */
  async rollback(): Promise<void> {
    assertDefined(this.intlcon);
    await this.intlcon.rollback();
    this._inTransaction = false;
  }

  /** Whether this connection has started a transaction that is not yet committed or rolled back. */
  getInTransaction(): boolean {
    return this._inTransaction;
  }

  /** Whether the driver still has the connection open. Sends nothing to the server. */
  isAlive(): boolean {
    /* The promise wrapper declares `state` too, but does not have it. */
    const state = (this.intlcon as any)?.connection.state;
    return !!state && state !== 'error' && state !== 'disconnected';
  }

  /** Checks the connection by running `select 1`. */
  async test(): Promise<void> {
    assertDefined(this.intlcon);
    await this.intlcon.query('select 1');
  }

  /**
   * Runs one query. Starts a transaction first when `autoCommit` is off and
   * none is open.
   *
   * For an `INSERT` or `UPDATE` with `returningFields` that changed exactly
   * one row, a second `SELECT` reads the fields back: an `INSERT` by the
   * table's `AUTO_INCREMENT` column, an `UPDATE` by its `WHERE` clause.
   * `DELETE` returns no rows. In cursor mode the result holds a
   * {@link MysqlCursor}.
   *
   * @param query - The query request.
   * @returns The rows, fields, cursor or affected row count.
   * @throws Error If the connection is closed, or whatever the driver throws.
   */
  async execute(query: QueryRequest): Promise<Adapter.Response> {
    assertDefined(this.intlcon);
    const intlcon = this.intlcon;
    // MySQL runs in autocommit mode by default; an explicit BEGIN is only
    // needed once per logical transaction. Re-issuing BEGIN while already
    // in a transaction would silently commit it early (MySQL semantics),
    // so it must be guarded with _inTransaction rather than called
    // unconditionally.
    if (!query.autoCommit && !this._inTransaction)
      await this.startTransaction();

    const params = query.params;
    const out: Adapter.Response = {};

    const m = query.sql.match(
      /\b(insert into|update|delete from)\b ("?\w+"?)/i,
    );
    if (m) {
      const [info] = (await intlcon.execute(query.sql, params)) as any;
      out.rowsAffected = info.affectedRows;
      if (query.autoCommit) await this.commit();

      if (out.rowsAffected === 1 && query.returningFields) {
        const table = m[2].replace(/"/g, '');
        const selectFields = query.returningFields.map(
          x => x.field + (x.alias ? ' as ' + x.alias : ''),
        );
        let sql = `select ${selectFields.join(',')} from ${table}\n`;
        const stmtType = m[1].toLowerCase();
        if (stmtType === 'insert into') {
          const pkColumn = await this._getAutoIncrementColumn(table);
          if (pkColumn && info.insertId) {
            sql += `where ${pkColumn} = ${info.insertId}`;
            await this._fillSelectResult(out, sql, undefined, query);
          }
          return out;
        }
        if (stmtType === 'update') {
          const m2 = query.sql.match(/\bwhere\b([\s\S]+)$/i);
          sql += m2 ? ' where ' + m2[1] : '';
          await this._fillSelectResult(out, sql, params, query);
          return out;
        }
      }
      return out;
    }

    const rowsAsArray = !query.objectRows;
    const rowType = query.objectRows ? 'object' : 'array';

    if (query.cursor) {
      // The driver reports a query on a lost connection to the connection's
      // `error` listeners only, so nothing would settle the promise below.
      if (!this.isAlive()) throw new Error('Connection lost');
      const rawQuery = (intlcon as any).connection.query(
        { sql: query.sql, rowsAsArray },
        params,
      );
      // .stream() must be called synchronously, right after the query is
      // created, before awaiting anything — otherwise mysql2 buffers rows
      // in its default (non-streaming) mode and the stream never emits.
      const fieldsPromise = new Promise<any[]>((resolve, reject) => {
        rawQuery.on('fields', (f: any[]) => resolve(f));
        rawQuery.on('error', reject);
      });
      this._watchCursorQuery(rawQuery);
      const cursor = new MysqlCursor(rawQuery, { rowType });
      out.fields = this._convertFields(await fieldsPromise);
      out.rowType = rowType;
      out.cursor = cursor;
      return out;
    }

    const [rows, fields] = (await intlcon.execute(
      { sql: query.sql, rowsAsArray } as any,
      params,
    )) as any;
    if (fields) {
      out.fields = this._convertFields(fields);
      out.rowType = rowType;
      out.rows = query.fetchRows ? rows.slice(0, query.fetchRows) : rows;
    }
    return out;
  }

  /**
   * Makes a cursor query fail when the connection is lost or closed before
   * the last row has arrived. The driver tells a lost connection only to
   * queries that have a callback, and a streamed query has none, so reading
   * its next row would wait forever.
   */
  private _watchCursorQuery(rawQuery: any) {
    const core = (this.intlcon as any).connection;
    const socket = core.stream;
    const stop = () => {
      core.off('error', fail);
      socket.off('close', onClose);
      rawQuery.off('end', stop);
      if (this._failCursor === fail) this._failCursor = undefined;
    };
    const fail = (error: Error) => {
      stop();
      rawQuery.emit('error', error);
    };
    const onClose = () => fail(new Error('Connection lost'));
    core.on('error', fail);
    socket.on('close', onClose);
    rawQuery.on('end', stop);
    this._failCursor = fail;
  }

  /** Looks up (and caches, in `autoIncrementColumnCache`) the `AUTO_INCREMENT` column name for `table`, used to re-select a just-inserted row when emulating `RETURNING`. */
  private async _getAutoIncrementColumn(
    table: string,
  ): Promise<string | undefined> {
    const cached = autoIncrementColumnCache.get(table);
    if (cached) return cached;
    assertDefined(this.intlcon);
    const [rows] = (await this.intlcon.query(
      'SELECT COLUMN_NAME FROM information_schema.COLUMNS ' +
        'WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ' +
        "AND EXTRA LIKE '%auto_increment%' LIMIT 1",
      [table],
    )) as any;
    const column = rows[0]?.COLUMN_NAME;
    if (column) autoIncrementColumnCache.set(table, column);
    return column;
  }

  /** Runs a synthesized `SELECT` and copies its rows/fields onto `out` - used to emulate `RETURNING` on `INSERT`/`UPDATE`. */
  private async _fillSelectResult(
    out: Adapter.Response,
    sql: string,
    params: Record<string, any> | undefined,
    query: QueryRequest,
  ) {
    assertDefined(this.intlcon);
    const rowsAsArray = !query.objectRows;
    const [rows, fields] = (await this.intlcon.execute(
      { sql, rowsAsArray } as any,
      params,
    )) as any;
    out.fields = this._convertFields(fields);
    out.rowType = query.objectRows ? 'object' : 'array';
    out.rows = rows;
  }

  /** Converts the driver's column metadata into SQB's portable {@link Adapter.Field} shape via `typeCodeMap`. */
  private _convertFields(fields: any[]) {
    const result: Adapter.Field[] = [];
    for (const f of fields) {
      const t = typeCodeMap[f.type] || { dataType: 'UNKNOWN', jsType: 'any' };
      result.push({
        fieldName: f.name,
        dataType: t.dataType,
        jsType: t.jsType,
        _inf: f,
      });
    }
    return result;
  }
}

/** Throws if the connection has already been closed. */
function assertDefined(d: unknown): asserts d {
  if (d == null) throw new Error('DB session is closed');
}
