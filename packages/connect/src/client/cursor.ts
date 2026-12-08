import _debug from 'debug';
import DoublyLinked from 'doublylinked';
import { TaskQueue } from 'power-tasks';
import { coerceToInt } from 'putil-varhelpers';
import { AsyncEventEmitter, TypedEventEmitterClass } from 'strict-typed-events';
import type { Adapter } from './adapter.js';
import { CursorStream, type CursorStreamOptions } from './cursor-stream.js';
import type { FieldInfoMap } from './field-info-map.js';
import {
  callFetchHooks,
  normalizeRowsToArrayRows,
  normalizeRowsToObjectRows,
} from './helpers.js';
import type { SqbConnection } from './sqb-connection.js';
import type { ObjectRow, QueryRequest } from './types.js';

const debug = _debug('sqb:cursor');

/** Events emitted by a {@link Cursor}. */
export interface CursorEvents {
  /** Emitted once the cursor is closed. */
  close: () => void;
  /** Emitted when fetching rows from the driver fails. */
  error: (error: unknown) => void;
  /** Emitted when the cursor reaches the end of the result set. */
  eof: () => void;
  /** Emitted when the cursor is moved back before the first row via `reset()`. */
  reset: () => void;
  /** Emitted after the cursor's position changes (unless the move was silent). */
  move: (row: any, rowNum: number) => void;
  /** Emitted once per row as new rows are fetched from the driver. */
  fetch: (row: any, rowNum: number) => void;
}

/**
 * Reads a query result row by row instead of loading every row into
 * `QueryResult.rows`. Returned in `QueryResult.cursor` when a query runs
 * with `{ cursor: true }`.
 *
 * A cursor moves forward only. Call {@link Cursor.cached} before reading
 * to keep fetched rows in memory, which lets it move backward too. Rows are
 * fetched from the database in batches of `fetchRows` (default 100).
 *
 * The cursor keeps its connection in use until it is closed. It closes
 * itself after the last row; otherwise call `close()` when done.
 *
 * You do not create a `Cursor` yourself.
 *
 * Events (see {@link CursorEvents}): `move`, `fetch`, `eof`, `reset`,
 * `close` and `error`.
 *
 * @example
 * ```ts
 * const { cursor } = await client.execute('select * from customers', {
 *   cursor: true,
 * });
 * try {
 *   let row;
 *   while ((row = await cursor!.next())) {
 *     console.log(row);
 *   }
 * } finally {
 *   await cursor!.close();
 * }
 * ```
 */
export class Cursor extends TypedEventEmitterClass<
  CursorEvents,
  CursorEvents,
  AsyncEventEmitter
>(AsyncEventEmitter as unknown as AsyncEventEmitter) {
  private readonly _connection: SqbConnection;
  private readonly _fields: FieldInfoMap;
  private readonly _prefetchRows: number;
  private readonly _request: QueryRequest;

  private _intlcur?: Adapter.Cursor;
  private _taskQueue = new TaskQueue();
  private _fetchCache = new DoublyLinked();
  private _rowNum = 0;
  private _fetchedAll = false;
  private _fetchedRows = 0;
  private _row: any;
  private _cache?: DoublyLinked;

  /**
   * Wraps a driver cursor. `SqbConnection.execute()` calls this; you do not
   * need to.
   *
   * @param connection - The connection the query ran on.
   * @param fields - Field metadata of the result.
   * @param adapterCursor - The driver cursor.
   * @param request - The executed request; its `fetchRows`, `objectRows` and other options apply to fetched rows.
   */
  constructor(
    connection: SqbConnection,
    fields: FieldInfoMap,
    adapterCursor: Adapter.Cursor,
    request: QueryRequest,
  ) {
    super();
    this._connection = connection;
    this._intlcur = adapterCursor;
    this._fields = fields;
    this._request = request;
    this._prefetchRows = request?.fetchRows || 100;
  }

  /**
   * The connection this cursor runs on.
   */
  get connection() {
    return this._connection;
  }

  /**
   * `true` while the cursor is before the first row.
   */
  get isBof(): boolean {
    return !this._rowNum;
  }

  /**
   * `true` once the cursor is closed.
   */
  get isClosed(): boolean {
    return !this._intlcur;
  }

  /**
   * `true` once the cursor has moved past the last row.
   */
  get isEof(): boolean {
    return this._fetchedAll && this.rowNum > this._fetchedRows;
  }

  /**
   * The number of rows fetched from the database so far.
   */
  get fetchedRows(): number {
    return this._fetchedRows;
  }

  /**
   * Metadata of the result's fields.
   */
  get fields(): FieldInfoMap {
    return this._fields;
  }

  /**
   * The current row, or `undefined` before the first row and after the last.
   */
  get row(): any {
    return this._row;
  }

  /**
   * The current row number, starting at 1. It is 0 before the first row.
   */
  get rowNum(): number {
    return this._rowNum;
  }

  /**
   * Enables the in-memory row cache, which is what makes backward seeking
   * (`prev()`, a negative `seek()`/`moveTo()` step, or `reset()`) possible -
   * without it, the cursor can only move forward. Must be called before any
   * rows have been fetched.
   *
   * @throws Error If rows have already been fetched.
   */
  cached(): void {
    if (this.fetchedRows)
      throw new Error('Cache can be enabled before fetching rows');
    if (!this._cache) this._cache = new DoublyLinked();
  }

  /**
   * Closes the cursor and emits `close`. The connection is released if
   * nothing else holds it. Does nothing if the cursor is already closed.
   *
   * @throws Error If the driver fails to close the cursor. An `error` event is emitted first.
   */
  async close(): Promise<void> {
    if (!this._intlcur) return;
    try {
      await this._intlcur.close();
      this._intlcur = undefined;
      debug('close');
      this.emit('close');
    } catch (err) {
      debug('close-error:', err);
      this.emit('error', err);
      throw err;
    }
  }

  /**
   * Fetches all remaining rows into the cache, then moves back to the row
   * the cursor was on. Needs the cache (see {@link Cursor.cached}). The
   * driver cursor is closed afterward, but the cursor keeps moving in both
   * directions over the cached rows.
   *
   * @returns The total number of rows in the result, which are now all in the cache.
   * @throws Error If the cache was not enabled with {@link Cursor.cached}.
   */
  async fetchAll(): Promise<number> {
    if (!this._cache)
      throw new Error('fetchAll() method needs cache to be enabled');
    const n = this.rowNum;
    await this._seek(Number.MAX_SAFE_INTEGER, true);
    await this._seek(n - this.rowNum, true);
    return this._fetchedRows;
  }

  /**
   * Moves the cursor to a row number and returns that row. Moving to an
   * earlier row needs the cache.
   *
   * @param rowNum - The row number to move to, starting at 1.
   * @returns The row at `rowNum`, or `undefined` if there is none.
   * @throws Error If moving backward and the cache was not enabled with {@link Cursor.cached}.
   *
   * @example
   * ```ts
   * cursor.cached();
   * await cursor.seek(10);
   * const row = await cursor.moveTo(3);
   * ```
   */
  async moveTo(rowNum: number): Promise<ObjectRow> {
    await this._seek(rowNum - this.rowNum);
    return this.row;
  }

  /**
   * Moves the cursor forward by one row and returns that row. After the
   * last row it returns `undefined`, emits `eof`, and the cursor closes
   * itself.
   *
   * @returns The next row, or `undefined` at the end.
   */
  async next(): Promise<ObjectRow> {
    debug('next');
    await this._seek(1);
    return this.row;
  }

  /**
   * Moves the cursor back by one row and returns that row.
   *
   * @returns The previous row, or `undefined` before the first row.
   * @throws Error If the cache was not enabled with {@link Cursor.cached}.
   */
  async prev(): Promise<ObjectRow> {
    await this._seek(-1);
    return this.row;
  }

  /**
   * Moves the cursor before the first row and emits `reset`. Needs the cache.
   *
   * @throws Error If the cache was not enabled with {@link Cursor.cached}.
   */
  reset() {
    if (!this._cache)
      throw new Error('reset() method needs cache to be enabled');
    this._cache.reset();
    this._rowNum = 0;
    this._row = undefined;
    this.emit('reset');
  }

  /**
   * Moves the cursor by `step` rows and returns the row it lands on.
   *
   * @param step - Number of rows to move. Positive moves forward, negative moves backward (needs the cache).
   * @returns The row the cursor lands on, or `undefined` if there is none.
   * @throws Error If `step` is negative and the cache was not enabled with {@link Cursor.cached}.
   */
  async seek(step: number): Promise<ObjectRow> {
    await this._seek(step);
    return this.row;
  }

  /**
   * Wraps this cursor in a Node.js `Readable` stream. The stream emits row
   * objects (`objectMode: true`) or the text of a JSON array of rows.
   *
   * @param options - Stream options.
   * @returns A new {@link CursorStream}.
   *
   * @example
   * ```ts
   * const stream = cursor.toStream({ objectMode: true });
   * stream.on('data', row => console.log(row));
   * ```
   */
  toStream(options?: CursorStreamOptions): CursorStream {
    return new CursorStream(this, options);
  }

  /** Returns a short description, such as `[object Cursor]`. */
  toString() {
    return '[object ' + Object.getPrototypeOf(this).constructor.name + ']';
  }

  /** Returns the same text as `toString()`. */
  inspect() {
    return this.toString();
  }

  // Shared by moveTo/next/prev/seek: walks the cache (if enabled), then the
  // prefetch buffer, fetching more rows from the driver via _fetchRows as
  // needed.
  /**
   * Moves the cursor by `step` rows. Use `seek()` instead.
   *
   * @param silent - When true, no `move` event is emitted.
   * @internal
   */
  async _seek(step: number, silent?: boolean): Promise<number> {
    step = coerceToInt(step, 0);
    // A closed cursor can still move forward over its cached rows
    if (!step || (step > 0 && this.isClosed && !this._cache))
      return this.rowNum;

    if (step < 0 && !this._cache)
      throw new Error('To move cursor back, it needs cache to be enabled');

    const _this = this;
    await this._taskQueue
      .enqueue(async () => {
        /* If moving backward */
        if (step < 0) {
          /* Seek cache */
          while (step < 0 && _this._cache?.cursor) {
            _this._row = _this._cache.prev();
            _this._rowNum--;
            step++;
          }
          return;
        }

        while (step > 0) {
          if (_this.isEof) return;
          /* Seek cache */
          while (
            step > 0 &&
            _this._cache &&
            (_this._row = _this._cache.next())
          ) {
            _this._rowNum++;
            step--;
          }

          /* Fetch from prefetch cache */
          while (step > 0 && (_this._row = _this._fetchCache.shift())) {
            _this._rowNum++;
            step--;
          }
          if (!step) return;
          if (_this._fetchedAll) {
            _this._rowNum++;
            _this.emit('eof');
            return;
          }
          // Closed with close() before the end: nothing more to read
          if (_this.isClosed) return;

          await _this._fetchRows();
        }
      })
      .toPromise();
    if (!silent) this.emit('move', this.row, this._rowNum);
    return this._rowNum;
  }

  // Fetches up to _prefetchRows rows from the driver cursor, normalizes and
  // caches them, and emits a 'fetch' event per row - or marks the cursor
  // exhausted and closes it once the driver returns no more rows. Throws if
  // the cursor is already closed.
  /**
   * Fetches the next batch of rows from the driver.
   *
   * @internal
   */
  async _fetchRows(): Promise<void> {
    if (!this._intlcur) throw new Error('Cursor is closed');
    let rows = await this._intlcur.fetch(this._prefetchRows);
    if (rows && rows.length) {
      debug('Fetched %d rows from database', rows.length);
      // Normalize rows
      rows = this._request.objectRows
        ? normalizeRowsToObjectRows(
            this._fields,
            this._intlcur.rowType,
            rows,
            this._request,
          )
        : normalizeRowsToArrayRows(
            this._fields,
            this._intlcur.rowType,
            rows,
            this._request,
          );
      callFetchHooks(rows, this._request);
      for (const [idx, row] of rows.entries()) {
        this.emit('fetch', row, this._rowNum + idx + 1);
      }
      /* Add rows to cache */
      if (this._cache) {
        this._cache.push(...rows);
      } else this._fetchCache.push(...rows);

      this._fetchedRows += rows.length;
      return;
    }
    this._fetchedAll = true;
    return this.close();
  }
}
