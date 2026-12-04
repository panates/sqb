import { utcOffsetText } from '@sqb/builder';
import type { Adapter, QueryRequest, RowType } from '@sqb/connect';
import type { Connection as MariadbDriverConnection } from 'mariadb';
import { MariadbCursor } from './mariadb-cursor.js';

/** Maps the `mariadb` driver's column type names to SQB's portable `{ dataType, jsType }` pair. */
const typeMap: Record<string, { dataType: string; jsType: string }> = {
  DECIMAL: { dataType: 'DECIMAL', jsType: 'number' },
  NEWDECIMAL: { dataType: 'DECIMAL', jsType: 'number' },
  TINY: { dataType: 'TINYINT', jsType: 'number' },
  SHORT: { dataType: 'SMALLINT', jsType: 'number' },
  LONG: { dataType: 'INT', jsType: 'number' },
  INT24: { dataType: 'MEDIUMINT', jsType: 'number' },
  FLOAT: { dataType: 'FLOAT', jsType: 'number' },
  DOUBLE: { dataType: 'DOUBLE', jsType: 'number' },
  BIGINT: { dataType: 'BIGINT', jsType: 'number' },
  TIMESTAMP: { dataType: 'TIMESTAMP', jsType: 'Date' },
  TIMESTAMP2: { dataType: 'TIMESTAMP', jsType: 'Date' },
  DATE: { dataType: 'DATE', jsType: 'Date' },
  NEWDATE: { dataType: 'DATE', jsType: 'Date' },
  TIME: { dataType: 'TIME', jsType: 'string' },
  TIME2: { dataType: 'TIME', jsType: 'string' },
  DATETIME: { dataType: 'DATETIME', jsType: 'Date' },
  DATETIME2: { dataType: 'DATETIME', jsType: 'Date' },
  YEAR: { dataType: 'YEAR', jsType: 'number' },
  BIT: { dataType: 'BIT', jsType: 'Buffer' },
  JSON: { dataType: 'JSON', jsType: 'string' },
  ENUM: { dataType: 'ENUM', jsType: 'string' },
  SET: { dataType: 'SET', jsType: 'string' },
  TINY_BLOB: { dataType: 'TINYBLOB', jsType: 'Buffer' },
  MEDIUM_BLOB: { dataType: 'MEDIUMBLOB', jsType: 'Buffer' },
  LONG_BLOB: { dataType: 'LONGBLOB', jsType: 'Buffer' },
  BLOB: { dataType: 'BLOB', jsType: 'Buffer' },
  VAR_STRING: { dataType: 'VARCHAR', jsType: 'string' },
  STRING: { dataType: 'CHAR', jsType: 'string' },
  VARCHAR: { dataType: 'VARCHAR', jsType: 'string' },
  GEOMETRY: { dataType: 'GEOMETRY', jsType: 'Buffer' },
  NULL: { dataType: 'UNKNOWN', jsType: 'any' },
};

/**
 * `@sqb/connect` {@link Adapter.Connection} wrapping a raw `mariadb` driver
 * connection: translates `QueryRequest`s into driver calls (including
 * cursor-mode streaming and `RETURNING`-on-`UPDATE` emulation, since
 * MariaDB doesn't support that natively) and normalizes results/column
 * metadata back into SQB's portable shape.
 */
export class MariadbConnection implements Adapter.Connection {
  private intlcon?: MariadbDriverConnection;
  private _inTransaction = false;
  private readonly _sessionTimeZone: string | false | undefined;
  private _appliedTimeZone?: string;
  private _noNamedZones = false;

  constructor(
    conn: MariadbDriverConnection,
    sessionTimeZone?: string | false | undefined,
  ) {
    this.intlcon = conn;
    this._sessionTimeZone = sessionTimeZone;
  }

  /**
   * Points the session's `time_zone` at the process's own zone, so that a
   * `TIMESTAMP` column stores the moment a `Date` actually names.
   *
   * A `Date` in SQB is a wall time, and that is what both paths write: the
   * dialect's literal and the driver's own formatting of a bound parameter
   * both produce a bare `'YYYY-MM-DD HH:mm:ss'` with no offset. MariaDB reads
   * such a value in the session's `time_zone` when it converts it for a
   * `TIMESTAMP` column, so with the session anywhere other than the process's
   * zone the stored instant moved by the difference - measured on MariaDB 11
   * with `time_zone='+00:00'` and a `+02:00` process, a `Date` of
   * `2026-07-15T09:05:22Z` was stored as epoch 1784113522 instead of
   * 1784106322, two hours out. Both paths were wrong in the same direction, so
   * reading the column back through the driver returned the original `Date`
   * and nothing inside the application noticed; what saw the wrong moment was
   * everything that compares by instant - `NOW()` in SQL, another service, a
   * report, a replica.
   *
   * Aligning the session is the whole fix, and it is the only one available:
   * putting the offset in the literal (what `@sqb/postgres-dialect` does)
   * cannot work here, because an offset-carrying literal is *converted* into
   * the session zone rather than having its offset dropped, so a `DATETIME`
   * column - which must keep the wall time - would start moving instead.
   * `DATETIME`, `DATE` and `TIME` are unaffected either way: no zone
   * conversion is applied to them.
   *
   * The zone is sent by **name** (`Europe/Berlin`), not as a fixed offset,
   * because a zone's offset depends on the date: a session pinned to `+02:00`
   * would store a January value an hour out. A server with no time-zone tables
   * loaded rejects a name, and only then does this fall back to the offset in
   * force now - which carries exactly that one-hour error for values on the
   * other side of a daylight-saving boundary. Load the tables
   * (`mysql_tzinfo_to_sql`) to avoid it, or pin `sessionTimeZone` yourself.
   *
   * @param sessionTimeZone - What to set, from `driverOptions`: `false` leaves
   *   the server's session untouched (the behaviour before this existed, for
   *   data written under it), a string is used as given and its failure is not
   *   swallowed, and `undefined` means the process's own zone as described.
   */
  async applySessionTimeZone(): Promise<void> {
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

  get sessionId(): any {
    return this.intlcon?.threadId;
  }

  /** Forcibly destroys the underlying connection - see the inline comment for why not a graceful `end()`. */
  async close() {
    if (!this.intlcon) return;
    const conn = this.intlcon;
    this.intlcon = undefined;
    // destroy() (not end()) because a cursor's stream may not have been
    // fully consumed; end() waits for all in-flight commands to finish
    // and would hang in that case.
    conn.destroy();
  }

  /**
   * Rolls back any open transaction, readying the connection to be
   * pooled/reused, and re-applies the session's time zone if the process's
   * offset has changed since it was set - a pooled connection can outlive a
   * daylight-saving transition. The common case costs a string comparison, so
   * the extra statement is issued twice a year at most.
   */
  async reset() {
    await this.rollback();
    await this.applySessionTimeZone();
  }

  /** Begins a transaction (`BEGIN`). */
  async startTransaction(): Promise<void> {
    assertDefined(this.intlcon);
    // MariaDB implicitly commits any already-active transaction when BEGIN
    // is issued again, so no "already in transaction" guard is needed here.
    await this.intlcon.beginTransaction();
    this._inTransaction = true;
  }

  /** Commits the current transaction. */
  async commit(): Promise<void> {
    assertDefined(this.intlcon);
    // COMMIT outside of an active transaction is a no-op in MariaDB.
    await this.intlcon.commit();
    this._inTransaction = false;
  }

  /** Rolls back the current transaction. */
  async rollback(): Promise<void> {
    assertDefined(this.intlcon);
    await this.intlcon.rollback();
    this._inTransaction = false;
  }

  getInTransaction(): boolean {
    return this._inTransaction;
  }

  /** Validates the connection with a trivial `SELECT 1`. */
  async test(): Promise<void> {
    assertDefined(this.intlcon);
    await this.intlcon.query('select 1');
  }

  /**
   * Executes one query: in cursor mode, wraps the driver's row stream in a
   * {@link MariadbCursor}; for an `UPDATE ... RETURNING`, executes the
   * update then runs a synthesized follow-up `SELECT` (MariaDB has no
   * native `RETURNING` on `UPDATE`); otherwise executes directly, reading
   * result rows/metadata off the driver's response (which carries a result
   * set for any statement with a `RETURNING` clause or a plain `SELECT`,
   * and just an affected-row count otherwise).
   */
  async execute(query: QueryRequest): Promise<Adapter.Response> {
    assertDefined(this.intlcon);
    const intlcon = this.intlcon;
    // MariaDB runs in autocommit mode by default; an explicit BEGIN is only
    // needed once per logical transaction. Re-issuing BEGIN while already
    // in a transaction would silently commit it early (MariaDB semantics),
    // so it must be guarded with _inTransaction rather than called
    // unconditionally.
    if (!query.autoCommit && !this._inTransaction)
      await this.startTransaction();

    const params = query.params;
    const rowsAsArray = !query.objectRows;
    const rowType: RowType = query.objectRows ? 'object' : 'array';
    const out: Adapter.Response = {};

    if (query.cursor) {
      const rawStream = intlcon.queryStream(
        { sql: query.sql, rowsAsArray },
        params,
      );
      const fieldsPromise = new Promise<any[]>((resolve, reject) => {
        rawStream.once('fields', (f: any[]) => resolve(f));
        rawStream.once('error', reject);
      });
      const cursor = new MariadbCursor(rawStream, { rowType });
      out.fields = this._convertFields(await fieldsPromise);
      out.rowType = rowType;
      out.cursor = cursor;
      return out;
    }

    // MariaDB has no UPDATE ... RETURNING (only INSERT/DELETE), so the
    // dialect strips RETURNING there and it must be emulated with a
    // follow-up SELECT reusing the original WHERE clause - the same
    // approach @sqb/mysql uses for every statement type.
    if (query.returningFields && /^\s*update\b/i.test(query.sql)) {
      const info: any = await intlcon.execute(
        { sql: query.sql, rowsAsArray },
        params,
      );
      if (query.autoCommit) await this.commit();
      out.rowsAffected = info.affectedRows;

      if (out.rowsAffected === 1) {
        const m = query.sql.match(/^\s*update\s+("?\w+"?)/i);
        const wm = query.sql.match(/\bwhere\b([\s\S]+)$/i);
        if (m && wm) {
          const table = m[1].replace(/"/g, '');
          const selectFields = query.returningFields.map(
            x => x.field + (x.alias ? ' as ' + x.alias : ''),
          );
          const sql = `select ${selectFields.join(',')} from ${table} where ${wm[1]}`;
          await this._fillSelectResult(out, sql, params, query);
        }
      }
      return out;
    }

    const result: any = await intlcon.execute(
      { sql: query.sql, rowsAsArray },
      params,
    );
    if (query.autoCommit) await this.commit();

    if (Array.isArray(result)) {
      // A RETURNING clause on INSERT/DELETE (or a plain SELECT) makes the
      // server respond with a result set instead of an OK packet - no
      // follow-up SELECT is needed to read back inserted/deleted rows.
      // `result` narrows to `any[]` here (a plain array type with no
      // `.meta`), even though at runtime the driver attaches a non-
      // enumerable `meta` property to it - cast back to `any` to read it.
      out.fields = this._convertFields((result as any).meta);
      out.rowType = rowType;
      out.rows = query.fetchRows ? result.slice(0, query.fetchRows) : result;
      if (query.returningFields) out.rowsAffected = result.length;
    } else {
      out.rowsAffected = result.affectedRows;
    }
    return out;
  }

  /** Runs a synthesized `SELECT` and copies its rows/fields onto `out` - used to emulate `RETURNING` on `UPDATE`. */
  private async _fillSelectResult(
    out: Adapter.Response,
    sql: string,
    params: Record<string, any> | undefined,
    query: QueryRequest,
  ) {
    assertDefined(this.intlcon);
    const rowsAsArray = !query.objectRows;
    const result: any = await this.intlcon.execute(
      { sql, rowsAsArray },
      params,
    );
    out.fields = this._convertFields(result.meta);
    out.rowType = query.objectRows ? 'object' : 'array';
    out.rows = result;
  }

  /** Converts the driver's column metadata into SQB's portable {@link Adapter.Field} shape via {@link typeMap}. */
  private _convertFields(fields: any[]) {
    const result: Adapter.Field[] = [];
    for (const f of fields) {
      const t = typeMap[f.type] || { dataType: 'UNKNOWN', jsType: 'any' };
      result.push({
        fieldName: f.name(),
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
