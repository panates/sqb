import type { Adapter, RowType } from '@sqb/connect';
import { readDateColumns } from './column-types.js';
import type { NativeColumnInfo } from './drivers/types.js';

/**
 * The {@link Adapter.Cursor} that {@link SqliteConnection.execute} returns in
 * cursor mode. It steps through the statement's rows, `nRows` at a time, and
 * reads date columns as `Date`s.
 */
export class SqliteCursor implements Adapter.Cursor {
  private _iterator?: IterableIterator<Record<string, any>>;
  private readonly _rowType: RowType;
  private readonly _columns: NativeColumnInfo[];
  private readonly _dateColumns: string[];

  /** @internal */
  constructor(
    iterator: IterableIterator<Record<string, any>>,
    opts: {
      rowType: RowType;
      columns: NativeColumnInfo[];
      dateColumns?: string[];
    },
  ) {
    this._iterator = iterator;
    this._rowType = opts.rowType;
    this._columns = opts.columns;
    this._dateColumns = opts.dateColumns || [];
  }

  /** Whether the cursor is closed. It closes itself when the rows run out. */
  get isClosed() {
    return !this._iterator;
  }

  /** Whether rows come as arrays or as objects. */
  get rowType(): RowType {
    return this._rowType;
  }

  /** Closes the cursor. Later {@link fetch} calls return `undefined`. */
  async close(): Promise<void> {
    this._iterator = undefined;
  }

  /**
   * Reads up to `nRows` more rows.
   *
   * @param nRows - The most rows to return.
   * @returns The rows, or `undefined` when no rows are left or the cursor is closed.
   */
  async fetch(nRows: number): Promise<any[] | undefined> {
    if (!this._iterator) return undefined;
    const rows: any[] = [];
    while (nRows-- > 0) {
      const r = this._iterator.next();
      if (r.done) {
        this._iterator = undefined;
        break;
      }
      /* Read date columns before shaping, so both row types get them. */
      readDateColumns(r.value, this._dateColumns);
      rows.push(
        this._rowType === 'array'
          ? this._columns.map(c => r.value[c.name])
          : r.value,
      );
    }
    return rows.length ? rows : undefined;
  }
}
