import { SerializationType } from '../../enums.js';
import { SerializeContext } from '../../serialize-context.js';
import { BaseField } from './base-field.js';

const GROUP_COLUMN_PATTERN = /^((?:[a-zA-Z][\w$]*\.){0,2})([\w$]+)$/;

// Implementation class behind the exported `GroupColumn`; the docs are on `export interface GroupColumn`.
class GroupColumnClass extends BaseField {
  get _type(): SerializationType {
    return SerializationType.GROUP_COLUMN;
  }

  /** Writes the column. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const o = {
      schema: this._schema,
      table: this._table,
      field: this._field,
      isReservedWord: !!(this._field && ctx.isReservedWord(this._field)),
    };
    return ctx.serialize(
      this._type,
      o,
      () =>
        (this._schema ? this._schema + '.' : '') +
        (this._table ? this._table + '.' : '') +
        (o.isReservedWord ? '"' + this._field + '"' : this._field),
    );
  }
}

/** Call and construct signatures of {@link GroupColumn}. */
export interface GroupColumnCtor {
  /**
   * Creates a `GROUP BY` column.
   *
   * @param value - The column, as a `[schema.][table.]field` string.
   * @throws TypeError If `value` is not in that format.
   */
  new (value: string): GroupColumn;
  /**
   * Creates a `GROUP BY` column.
   *
   * @param value - The column, as a `[schema.][table.]field` string.
   * @throws TypeError If `value` is not in that format.
   */
  (value: string): GroupColumn;
  /** @internal */
  prototype: GroupColumn;
}

/**
 * Creates a `GROUP BY` column. Callable with or without `new`.
 *
 * @see {@link GroupColumnCtor} for the parameters.
 */
export const GroupColumn = function (this: GroupColumn, value: string) {
  if (!(this instanceof GroupColumn)) return new GroupColumn(value);
  BaseField.call(this);
  const m = value.match(GROUP_COLUMN_PATTERN);
  if (!m) throw new TypeError(`"${value}" does not match group column format`);
  this._field = m[2];
  if (m[1]) {
    const a = m[1].split(/\./g);
    a.pop();
    this._table = a.pop();
    this._schema = a.pop();
  }
} as GroupColumnCtor;

GroupColumn.prototype = GroupColumnClass.prototype;
GroupColumn.prototype.constructor = GroupColumn;

/**
 * A column of a `GROUP BY` clause, written as `[schema.][table.]field`. A field
 * name that is a reserved word is double-quoted.
 *
 * {@link Select.groupBy} turns its strings into `GroupColumn` elements. Create
 * one yourself with {@link GroupColumn}, with or without `new`.
 *
 * @example
 * ```ts
 * Select().from('customers').groupBy('country');
 * // select * from customers group by country
 * ```
 */
export interface GroupColumn extends GroupColumnClass {}
