import _debug from 'debug';
import { Readable } from 'stream';
import type { Cursor } from './cursor.js';

/** Options for {@link Cursor.toStream}. */
export interface CursorStreamOptions {
  /**
   * When true, the stream emits one row object per `data` event. Otherwise
   * it emits text chunks that together form one JSON array of rows.
   * Default: `false`.
   */
  objectMode?: boolean;
  /** The most rows to stream. The stream ends after this many rows. Default: no limit. */
  limit?: number;
}

const inspect = Symbol.for('nodejs.util.inspect.custom');
const debug = _debug('sqb:cursorstream');

/**
 * A Node.js `Readable` stream over a {@link Cursor}'s rows. Create it with
 * `cursor.toStream()`.
 *
 * In object mode it emits each row as it is. Otherwise it emits text that
 * forms one JSON array: `[`, the rows as `JSON.stringify(row)` separated by
 * commas, then `]`. You can pipe that straight into an HTTP response.
 *
 * Closing the stream, or reaching its end, closes the cursor.
 *
 * @example
 * ```ts
 * const stream = cursor.toStream({ objectMode: true });
 * stream.on('data', row => console.log(row));
 * stream.on('end', () => console.log('done'));
 * ```
 */
export class CursorStream extends Readable {
  private readonly _cursor: Cursor;
  private readonly _objectMode?: boolean;
  private readonly _limit: number;
  private _rowNum = -1;
  private _eof = false;

  /**
   * @param cursor - The cursor to read rows from.
   * @param options - Stream options. They are also passed to `Readable`.
   */
  constructor(cursor: Cursor, options?: CursorStreamOptions) {
    super(options);

    this._cursor = cursor;
    this._objectMode = options?.objectMode;
    this._limit = options?.limit || Number.MAX_SAFE_INTEGER;

    this.on('end', () => {
      this.close().catch(() => false);
    });

    cursor.once('close', () => this.emit('close'));
    cursor.on('error', err => this.emit('error', err));
  }

  /**
   * `true` once the underlying cursor is closed.
   */
  get isClosed(): boolean {
    return this._cursor.isClosed;
  }

  /**
   * Pauses and unpipes the stream, then closes the cursor.
   */
  close(): Promise<void> {
    this.pause();
    this.unpipe();
    return this._cursor.close();
  }

  /** Returns a short description, such as `[object CursorStream]`. */
  toString(): string {
    return '[object ' + Object.getPrototypeOf(this).constructor.name + ']';
  }

  /** Returns the same text as `toString()`, for Node's `util.inspect`. */
  [inspect]() {
    return this.toString();
  }

  /** Reads the next row from the cursor. Called by Node's stream machinery; do not call it yourself. */
  _read() {
    if (this._rowNum >= this._limit) {
      // Mirror the natural-EOF path below: close the JSON array (or push
      // null directly in object mode) instead of manually emitting 'end',
      // which skipped push(null) and left the buffer without its closing
      // ']' and the Readable state machine without a proper EOF signal.
      if (this._eof) {
        this.push(null);
        return;
      }
      this._eof = true;
      if (!this._objectMode) this.push(']');
      else this.push(null);
      return;
    }
    this._cursor
      .next()
      .then(row => {
        if (this._eof) return this.push(null);
        let buf = '';
        if (this._rowNum < 0) {
          this._rowNum = 0;
          if (!this._objectMode) buf += '[';
        }
        if (!row) {
          this._eof = true;
          if (!this._objectMode) {
            buf += ']';
            this.push(buf);
          } else this.push(null);
          return;
        }
        this._rowNum++;
        if (this._objectMode) this.push(row);
        else {
          if (this._rowNum > 1) buf += ',';
          this.push(buf + JSON.stringify(row));
        }
      })
      .catch(err => {
        /* istanbul ignore next */
        if (typeof this.destroy == 'function') this.destroy(err);
        else this.emit('error', err);
        this.close().catch(() => 0);
      });
  }

  /**
   * Emits an event, like `Readable.emit`. An `error` event with no
   * listener is dropped instead of thrown.
   */
  emit(event: string | symbol, ...args: any[]): boolean {
    // Node's EventEmitter throws when 'error' is emitted with no listener
    // attached; guard against that specifically. Exceptions thrown by
    // listeners of other events (e.g. a consumer's 'data'/'end' handler)
    // must propagate normally instead of being silently swallowed.
    if (event === 'error' && !this.listenerCount('error')) {
      debug('unhandled error event ignored', args[0]);
      return false;
    }
    return super.emit(event, ...args);
  }
}
