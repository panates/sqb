import type { Adapter, RowType } from '@sqb/connect';
import type { Query as RawQuery } from 'mysql2';

/**
 * The {@link Adapter.Cursor} a cursor-mode query returns on MySQL. It reads
 * the rows of a `mysql2` query stream, `nRows` at a time.
 */
export class MysqlCursor implements Adapter.Cursor {
  private _iterator?: AsyncIterableIterator<any>;
  private readonly _rowType: RowType;

  /** @internal */
  constructor(
    rawQuery: RawQuery,
    opts: {
      rowType: RowType;
    },
  ) {
    this._rowType = opts.rowType;
    this._iterator = rawQuery.stream()[Symbol.asyncIterator]();
  }

  /** Whether the cursor is closed. It closes itself when the rows run out. */
  get isClosed() {
    return !this._iterator;
  }

  /** Whether rows come as arrays or as objects. */
  get rowType(): RowType {
    return this._rowType;
  }

  /** Marks the cursor closed. Later {@link fetch} calls return `undefined`. */
  // Only drops the iterator; the underlying stream is not closed (suspected
  // bug, compare MariadbCursor.close).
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
      const r = await this._iterator.next();
      if (r.done) {
        this._iterator = undefined;
        break;
      }
      rows.push(r.value);
    }
    return rows.length ? rows : undefined;
  }
}
