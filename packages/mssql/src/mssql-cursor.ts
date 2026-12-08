import type { Adapter, RowType } from '@sqb/connect';
import type { Request } from 'mssql';

/**
 * The {@link Adapter.Cursor} a cursor-mode query returns on SQL Server. It
 * buffers the rows of a streaming `mssql` request and hands them out
 * `nRows` at a time. The request is paused while 100 or more rows wait in
 * the buffer.
 */
export class MssqlCursor implements Adapter.Cursor {
  private readonly _rowType: RowType;
  private _request?: Request;
  private _buffer: any[] = [];
  private _done = false;
  private _error?: Error;
  private _waiter?: () => void;

  /** @internal */
  constructor(
    request: Request,
    opts: {
      rowType: RowType;
    },
  ) {
    this._rowType = opts.rowType;
    this._request = request;
    request.on('row', (row: any) => {
      this._buffer.push(this._rowType === 'array' ? Object.values(row) : row);
      // Basic backpressure: pause once a reasonable amount is buffered,
      // resume once fetch() has drained it below the threshold.
      if (this._buffer.length >= 100) request.pause();
      this._notify();
    });
    request.on('error', (err: Error) => {
      this._error = err;
      this._notify();
    });
    request.on('done', () => {
      this._done = true;
      this._notify();
    });
  }

  /** Whether the cursor is closed. It closes itself when the rows run out or an error occurs. */
  get isClosed() {
    return !this._request;
  }

  /** Whether rows come as arrays or as objects. */
  get rowType(): RowType {
    return this._rowType;
  }

  /** Closes the cursor and cancels the streaming request. A no-op if already closed. */
  async close(): Promise<void> {
    if (!this._request) return;
    const request = this._request;
    this._request = undefined;
    request.cancel();
  }

  /**
   * Waits until `nRows` rows are buffered or the stream ends, then returns up
   * to `nRows` of them.
   *
   * @param nRows - The most rows to return.
   * @returns The rows, or `undefined` when no rows are left or the cursor is closed.
   * @throws Error The error the request reported. The cursor is closed then.
   */
  async fetch(nRows: number): Promise<any[] | undefined> {
    if (!this._request) return undefined;
    while (this._buffer.length < nRows && !this._done && !this._error) {
      await new Promise<void>(resolve => (this._waiter = resolve));
    }
    if (this._error) {
      const err = this._error;
      this._request = undefined;
      throw err;
    }
    const rows = this._buffer.splice(0, nRows);
    if (this._request && this._buffer.length < 100) this._request.resume();
    if (this._done && !this._buffer.length) this._request = undefined;
    return rows.length ? rows : undefined;
  }

  /** Wakes up a pending `fetch()` call, if one is waiting on new data. */
  private _notify() {
    if (this._waiter) {
      const w = this._waiter;
      this._waiter = undefined;
      w();
    }
  }
}
