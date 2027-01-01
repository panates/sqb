import type { Adapter, RowType } from '@sqb/connect';
import { type Connection, ConnectionState, Cursor } from 'postgrejs';

/**
 * The {@link Adapter.Cursor} a cursor-mode query returns on PostgreSQL. It is
 * the `postgrejs` `Cursor` itself, with `rowType` given as `'array'` or
 * `'object'`.
 */
export class PgCursor extends Cursor implements Adapter.Cursor {
  /** Whether rows come as arrays or as objects. */
  // @ts-ignore
  override rowType: RowType;

  /**
   * Wraps a `postgrejs` cursor. The result uses the given cursor as its
   * prototype, so reads and calls still reach the live cursor and its state.
   * Its `close()` also succeeds after the connection is lost, when nothing is
   * left to close on the server.
   *
   * @param cursor - The cursor the driver returned.
   * @param connection - The connection the cursor runs on. Without it, `close()` rejects after the connection is lost.
   * @returns The same cursor, seen as a `PgCursor`.
   */
  static create(cursor: Cursor, connection?: Connection): PgCursor {
    const out = {
      rowType: cursor.rowType === 'array' ? 'array' : 'object',
      async close() {
        try {
          await cursor.close.call(this);
        } catch (e) {
          // An error here would keep the cursor open, and with it the
          // connection out of the pool, forever.
          if (!connection || connection.state === ConnectionState.READY)
            throw e;
        }
      },
    };
    Object.setPrototypeOf(out, cursor);
    return out as PgCursor;
  }
}
