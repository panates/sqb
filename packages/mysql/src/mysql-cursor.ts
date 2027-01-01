import type { Readable } from 'node:stream';
import type { Adapter, RowType } from '@sqb/connect';
import type { Query as RawQuery } from 'mysql2';

/**
 * The {@link Adapter.Cursor} a cursor-mode query returns on MySQL. It reads
 * the rows of a `mysql2` query stream, `nRows` at a time.
 */
export class MysqlCursor implements Adapter.Cursor {
  private _iterator?: AsyncIterableIterator<any>;
  private readonly _rowType: RowType;
  private readonly _stream: Readable;

  /** @internal */
  constructor(
    rawQuery: RawQuery,
    opts: {
      rowType: RowType;
    },
  ) {
    this._rowType = opts.rowType;
    this._stream = rawQuery.stream();
    // The iterator listens for errors only from the first read on. An error
    // before that would be an uncaught exception; the first read rejects
    // with it anyway.
    this._stream.on('error', () => undefined);
    this._iterator = this._stream[Symbol.asyncIterator]();
  }

  /** Whether the cursor is closed. It closes itself when the rows run out. */
  get isClosed() {
    return !this._iterator;
  }

  /** Whether rows come as arrays or as objects. */
  get rowType(): RowType {
    return this._rowType;
  }

  /** Closes the cursor and stops the driver's stream. Later {@link fetch} calls return `undefined`. */
  async close(): Promise<void> {
    this._iterator = undefined;
    // Destroying the stream resumes the paused connection, so mysql2 reads
    // and drops the remaining rows; otherwise the next query on the
    // connection waits forever.
    this._stream.destroy();
  }

  /**
   * Reads up to `nRows` more rows.
   *
   * @param nRows - The most rows to return.
   * @returns The rows, or `undefined` when no rows are left or the cursor is closed.
   * @throws Error The error that ended the result early, such as a lost connection.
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
