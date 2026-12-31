import type { Readable } from 'node:stream';
import type { Adapter, RowType } from '@sqb/connect';

/**
 * The {@link Adapter.Cursor} a cursor-mode query returns on MariaDB. It reads
 * the rows of a `mariadb` query stream, `nRows` at a time.
 */
export class MariadbCursor implements Adapter.Cursor {
  private _iterator?: AsyncIterableIterator<any>;
  private readonly _rowType: RowType;
  private readonly _stream: Readable;
  private _error?: Error;

  /** @internal */
  constructor(
    stream: Readable,
    opts: {
      rowType: RowType;
    },
  ) {
    this._rowType = opts.rowType;
    this._stream = stream;
    // The driver emits `error` without destroying the stream, and the
    // iterator listens only from the first read on. An error before that
    // would be lost, and the rows that did arrive would look like all of them.
    stream.on('error', (error: Error) => (this._error ??= error));
    this._iterator = stream[Symbol.asyncIterator]();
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
    // mariadb's stream exposes a custom close() that stops pulling further
    // rows and resumes the underlying socket, so an early close doesn't
    // leave it paused mid-backpressure.
    (this._stream as any).close?.();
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
        if (this._error) throw this._error;
        break;
      }
      rows.push(r.value);
    }
    return rows.length ? rows : undefined;
  }
}
