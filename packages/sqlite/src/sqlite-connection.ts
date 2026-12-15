import type { Adapter, QueryRequest } from '@sqb/connect';
import {
  dateColumnNames,
  mapDeclaredType,
  readDateColumns,
  writeDateParam,
} from './column-types.js';
import type {
  NativeColumnInfo,
  NativeDatabase,
  NativeStatement,
} from './drivers/types.js';
import { SqliteCursor } from './sqlite-cursor.js';

/**
 * The {@link Adapter.Connection} that {@link SqliteAdapter.connect} returns.
 * It runs SQB's query requests on a `node:sqlite` or `bun:sqlite` database
 * and returns the results in SQB's shape. For an `INSERT` or `UPDATE` that
 * asks for returned fields, it reads the row back with a second `SELECT`.
 * You get it from `SqbClient`; you do not create it yourself.
 *
 * Columns declared as `DATE`, `DATETIME`, `TIMESTAMP` or `TIMESTAMPTZ` are
 * reported as `Date` and their text values are read as `Date`s. A `Date`
 * parameter is bound as its wall-time text, since neither SQLite module can
 * bind a `Date`.
 */
export class SqliteConnection implements Adapter.Connection {
  private intlcon?: NativeDatabase;

  /** @internal */
  constructor(
    db: NativeDatabase,
    private _onClose: () => void | Promise<void>,
  ) {
    this.intlcon = db;
  }

  /** The `node:sqlite` database this wraps, or `undefined` once closed. */
  get driverConnection(): NativeDatabase | undefined {
    return this.intlcon;
  }

  /** Always `0`: SQLite has no server session. */
  get sessionId(): any {
    return 0;
  }

  /** Closes the connection. A file database is closed when its last connection closes; see {@link SqliteAdapter.connect}. */
  async close() {
    if (this.intlcon) {
      this.intlcon = undefined;
      await this._onClose();
    }
  }

  /** Rolls back any open transaction, readying the connection to be pooled/reused. */
  async reset() {
    return this.rollback();
  }

  /** Begins a transaction (`BEGIN`), swallowing the driver's error for a transaction already being open rather than throwing. */
  async startTransaction(): Promise<void> {
    assertDefined(this.intlcon);
    try {
      this.intlcon.exec('BEGIN');
    } catch (e) {
      if (e instanceof Error && e.message.match(/within a transaction/)) return;
      throw e;
    }
  }

  /** Commits the current transaction, swallowing the driver's error for no transaction being open rather than throwing. */
  async commit(): Promise<void> {
    assertDefined(this.intlcon);
    try {
      this.intlcon.exec('COMMIT');
    } catch (e) {
      if (e instanceof Error && e.message.match(/no transaction/)) return;
      throw e;
    }
  }

  /** Rolls back the current transaction, swallowing the driver's error for no transaction being open rather than throwing. */
  async rollback(): Promise<void> {
    assertDefined(this.intlcon);
    try {
      this.intlcon.exec('ROLLBACK');
    } catch (e) {
      if (e instanceof Error && e.message.match(/no transaction/)) return;
      throw e;
    }
  }

  /** Whether a transaction is open, as the database reports it. `false` once closed. */
  getInTransaction(): boolean {
    return !!this.intlcon?.inTransaction;
  }

  /** Checks the connection by running `select 1`. */
  async test(): Promise<void> {
    assertDefined(this.intlcon);
    this.intlcon.exec('select 1');
  }

  /**
   * Runs one query. Starts a transaction first when `autoCommit` is off.
   *
   * For an `INSERT` or `UPDATE` with `returningFields` that changed exactly
   * one row, a second `SELECT` reads the fields back: an `INSERT` by
   * `rowid`, an `UPDATE` by its `WHERE` clause. `DELETE` returns no rows. A
   * statement with no result set (DDL, `PRAGMA`, ...) is only run. In cursor
   * mode the result holds a {@link SqliteCursor}; otherwise up to
   * `fetchRows` rows are read at once.
   *
   * @param query - The query request.
   * @returns The rows, fields, cursor or affected row count.
   * @throws Error If the connection is closed, or whatever the driver throws.
   */
  async execute(query: QueryRequest): Promise<Adapter.Response> {
    assertDefined(this.intlcon);
    const intlcon = this.intlcon;
    if (!query.autoCommit) await this.startTransaction();

    const params = query.params ? mapParams(query.params) : undefined;
    const out: Adapter.Response = {};

    const m = query.sql.match(
      /\b(insert into|update|delete from)\b ("?\w+"?)/i,
    );
    if (m) {
      const stmt = intlcon.prepare(query.sql);
      const info = stmt.run(params);
      out.rowsAffected = info.changes;
      if (query.autoCommit) await this.commit();

      if (out.rowsAffected === 1 && query.returningFields) {
        const selectFields = query.returningFields.map(
          x => x.field + (x.alias ? ' as ' + x.alias : ''),
        );
        let sql = `select ${selectFields.join(',')} from ${m[2]}\n`;
        const stmtType = m[1].toLowerCase();
        if (stmtType === 'insert into') {
          sql += 'where rowid = ' + info.lastInsertRowid;
          const selStmt = intlcon.prepare(sql);
          this._fillSelectResult(out, selStmt, selStmt.all(), query);
          return out;
        }
        if (stmtType === 'update') {
          const m2 = query.sql.match(/\bwhere\b([\s\S]+)$/i);
          sql += m2 ? ' where ' + m2[1] : '';
          const selStmt = intlcon.prepare(sql);
          this._fillSelectResult(
            out,
            selStmt,
            selStmt.all(pickParams(sql, params)),
            query,
          );
          return out;
        }
      }
      return out;
    }

    const stmt = intlcon.prepare(query.sql);
    if (!stmt.columns().length) {
      // A statement with no result set (DDL, PRAGMA, `INSERT OR REPLACE`,
      // ...). `iterate()` is lazy - it would not run the statement until
      // its first `next()` - so run it outright.
      const info = stmt.run(params);
      if (/^\s*(insert|replace|update|delete)\b/i.test(query.sql))
        out.rowsAffected = info.changes;
      if (query.autoCommit) await this.commit();
      return out;
    }

    const rowType = query.objectRows ? 'object' : 'array';
    const iterator = stmt.iterate(params);
    const columns = stmt.columns();
    out.fields = this._convertFields(columns);
    out.rowType = rowType;
    const cursor = new SqliteCursor(iterator, {
      rowType,
      columns,
      dateColumns: dateColumnNames(columns),
    });
    if (query.cursor) {
      out.cursor = cursor;
    } else {
      out.rows = await cursor.fetch(query.fetchRows || Infinity);
    }
    return out;
  }

  /** Copies a synthesized `SELECT` statement's rows/fields onto `out` - used to emulate `RETURNING` on `INSERT`/`UPDATE`. */
  private _fillSelectResult(
    out: Adapter.Response,
    stmt: NativeStatement,
    rows: Record<string, any>[],
    query: QueryRequest,
  ) {
    const columns = stmt.columns();
    out.fields = this._convertFields(columns);
    out.rowType = query.objectRows ? 'object' : 'array';
    const dateColumns = dateColumnNames(columns);
    for (const row of rows) readDateColumns(row, dateColumns);
    out.rows =
      out.rowType === 'array'
        ? rows.map(r => columns.map(c => r[c.name]))
        : rows;
  }

  /** Converts the driver's column metadata into SQB's portable {@link Adapter.Field} shape via {@link mapDeclaredType}. */
  private _convertFields(columns: NativeColumnInfo[]) {
    const result: Adapter.Field[] = [];
    for (const c of columns) {
      const { dataType, jsType } = mapDeclaredType(c.declaredType);
      result.push({
        fieldName: c.name,
        dataType,
        jsType,
        _inf: c,
      });
    }
    return result;
  }
}

/** Throws if the connection has already been closed. */
function assertDefined(d: unknown): asserts d {
  if (d == null) throw new Error('DB session is closed');
}

/** Rewrites SQB's plain-named params (`{ name: value }`) into the `:name`-prefixed keys both `node:sqlite` and `bun:sqlite` require for named binding. */
function mapParams(params: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of Object.keys(params)) out[':' + k] = writeDateParam(params[k]);
  return out;
}

/**
 * Keeps only the (already `:`-prefixed) params that `sql` references:
 * `node:sqlite` throws on a named parameter the statement doesn't have, and
 * the `SET` values of an `UPDATE` are not part of its re-`SELECT`.
 */
function pickParams(
  sql: string,
  params?: Record<string, any>,
): Record<string, any> | undefined {
  if (!params) return params;
  const used = new Set(sql.match(/:[\w$]+/g));
  const out: Record<string, any> = {};
  for (const k of Object.keys(params)) if (used.has(k)) out[k] = params[k];
  return out;
}
