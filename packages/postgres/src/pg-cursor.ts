import type { Adapter, RowType } from '@sqb/connect';
import { Cursor } from 'postgrejs';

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
   *
   * @param cursor - The cursor the driver returned.
   * @returns The same cursor, seen as a `PgCursor`.
   */
  static create(cursor: Cursor): PgCursor {
    const out = {
      rowType: cursor.rowType === 'array' ? 'array' : 'object',
    };
    Object.setPrototypeOf(out, cursor);
    return out as PgCursor;
  }
}
