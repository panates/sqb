import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { BaseField } from './base-field.js';

const ORDER_COLUMN_PATTERN =
  /^([-+])?((?:[a-zA-Z_][\w$]*\.){0,2})([a-zA-Z_][\w$]*|\*) *(asc|dsc|desc|ascending|descending)?$/i;

// Implementation class behind the exported `OrderColumn`; the docs are on `export interface OrderColumn`.
class OrderColumnClass extends BaseField {
  /** @internal */
  declare _descending?: boolean;

  get _type(): SerializationType {
    return SerializationType.ORDER_COLUMN;
  }

  /** Writes the column and `desc` when it sorts descending. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const o = {
      schema: this._schema,
      table: this._table,
      field: this._field,
      descending: !!this._descending,
      isReservedWord: !!(this._field && ctx.isReservedWord(this._field)),
    };
    return ctx.serialize(
      this._type,
      o,
      () =>
        (o.schema ? o.schema + '.' : '') +
        (o.table ? o.table + '.' : '') +
        (o.isReservedWord ? '"' + o.field + '"' : o.field) +
        (o.descending ? ' desc' : ''),
    );
  }
}

/** Call and construct signatures of {@link OrderColumn}. */
export interface OrderColumnCtor {
  /**
   * Creates an `ORDER BY` column.
   *
   * @param value - The column, as a `[-|+][schema.][table.]field [asc|desc|dsc|ascending|descending]` string.
   * @throws TypeError If `value` is not in that format.
   */
  new (value: string): OrderColumn;
  /**
   * Creates an `ORDER BY` column.
   *
   * @param value - The column, as a `[-|+][schema.][table.]field [asc|desc|dsc|ascending|descending]` string.
   * @throws TypeError If `value` is not in that format.
   */
  (value: string): OrderColumn;
  /** @internal */
  prototype: OrderColumn;
}

/**
 * Creates an `ORDER BY` column. Callable with or without `new`.
 *
 * @see {@link OrderColumnCtor} for the parameters.
 */
export const OrderColumn = function (this: OrderColumn, value: string) {
  if (!(this instanceof OrderColumn)) return new OrderColumn(value);
  SqlElement.call(this);
  const m = value.match(ORDER_COLUMN_PATTERN);
  if (!m) throw new TypeError(`"${value}" does not match order column format`);
  this._field = m[3];
  if (m[2]) {
    const a = m[2].split(/\./g);
    a.pop();
    this._table = a.pop();
    this._schema = a.pop();
  }
  this._descending = !!(
    m[1] === '-' ||
    (!m[1] &&
      m[4] &&
      ['dsc', 'desc', 'descending'].includes(m[4].toLowerCase()))
  );
} as OrderColumnCtor;

OrderColumn.prototype = OrderColumnClass.prototype;
OrderColumn.prototype.constructor = OrderColumn;

/**
 * A column of an `ORDER BY` clause, written as `[schema.][table.]field [desc]`.
 * A field name that is a reserved word is double-quoted.
 *
 * The string may start with `-` (descending) or `+` (ascending), or end with
 * `asc`, `ascending`, `desc`, `dsc` or `descending` (any case). When it has
 * both a sign and a suffix, the sign wins: `'+name desc'` sorts ascending.
 *
 * {@link Select.orderBy} turns its strings into `OrderColumn` elements. Create
 * one yourself with {@link OrderColumn}, with or without `new`.
 *
 * @example
 * ```ts
 * Select().from('customers').orderBy('-created_at', 'name asc', '+id');
 * // select * from customers order by created_at desc, name, id
 * ```
 */
export interface OrderColumn extends OrderColumnClass {}
