import type { Adapter, RowType } from '@sqb/connect';
import type { ResultSet } from 'oracledb';

/**
 * The {@link Adapter.Cursor} a cursor-mode query returns on Oracle. It reads
 * an `oracledb` `ResultSet`, `nRows` at a time, and removes the `row$number`
 * column that the dialect's `ROWNUM` pagination adds.
 */
export class OraCursor implements Adapter.Cursor {
  private _resultSet?: ResultSet<any>;
  private readonly _rowType: RowType;
  private readonly _rowNumberIdx?: number;
  private readonly _rowNumberName?: string;

  /** @internal */
  constructor(
    resultSet: ResultSet<any>,
    opts: {
      rowType: RowType;
      rowNumberIdx?: number;
      rowNumberName?: string;
    },
  ) {
    this._rowType = opts.rowType;
    this._resultSet = resultSet;
    this._rowNumberIdx = opts.rowNumberIdx;
    this._rowNumberName = opts.rowNumberName;
  }

  /** Whether {@link close} has been called. */
  get isClosed() {
    return !this._resultSet;
  }

  /** Whether rows come as arrays or as objects. */
  get rowType(): RowType {
    return this._rowType;
  }

  /** Closes the underlying `ResultSet`. A no-op if already closed. */
  async close(): Promise<void> {
    if (!this._resultSet) return;
    const resultSet = this._resultSet;
    return new Promise((resolve, reject) => {
      resultSet.close(err => {
        if (err) return reject(err);
        this._resultSet = undefined;
        resolve();
      });
    });
  }

  /**
   * Reads up to `nRows` more rows.
   *
   * @param nRows - The most rows to return.
   * @returns The rows, or `undefined` when no rows are left or the cursor is closed.
   */
  fetch(nRows: number): Promise<any[] | undefined> {
    return new Promise((resolve, reject) => {
      if (!this._resultSet) return resolve(undefined);
      const resultSet = this._resultSet;
      resultSet.getRows(nRows, (err, rows?) => {
        if (err) return reject(err);
        if (!(rows && rows.length)) return resolve(undefined);
        /* remove row$number fields */
        if (this._rowNumberName) {
          for (const row of rows) {
            if (Array.isArray(row)) row.splice(this._rowNumberIdx || 0, 1);
            else delete row[this._rowNumberName];
          }
        }
        resolve(rows);
      });
    });
  }
}
