import { SerializationType } from '../../enums.js';
import { printArray } from '../../helpers.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { Field } from './field.js';
import { OrderColumn } from './order-column.js';

// Implementation class behind the exported `StringAgg`; the docs are on `export interface StringAgg`.
class StringAggClass extends SqlElement {
  /** @internal */
  _field!: SqlElement;
  /** @internal */
  _delimiter!: string;
  /** @internal */
  _orderBy?: (OrderColumn | SqlElement)[];
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.STRINGAGG_STATEMENT;
  }

  /**
   * Sets the text put between the values. Default: `,`.
   *
   * @param value - The delimiter.
   * @returns This expression, for chaining.
   */
  delimiter(value: string): this {
    this._delimiter = value;
    return this;
  }

  /**
   * Adds columns that set the order of the values.
   *
   * @param field - Column strings, in the {@link OrderColumn} format, or SQL elements. Falsy values are skipped.
   * @returns This expression, for chaining.
   * @throws TypeError If a string is not in the `OrderColumn` format.
   */
  orderBy(...field: (string | SqlElement)[]): this {
    this._orderBy = this._orderBy || [];
    for (const arg of field) {
      if (!arg) continue;
      this._orderBy.push(typeof arg === 'string' ? OrderColumn(arg) : arg);
    }
    return this;
  }

  /**
   * Sets the alias, written after the expression when it is a column of a
   * {@link Select}.
   *
   * @param alias - The column alias.
   * @returns This expression, for chaining.
   */
  as(alias: string): this {
    this._alias = alias;
    return this;
  }

  /** Writes the aggregate. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const q = {
      field: ctx.anyToSQL(this._field),
      delimiter: this._delimiter,
      orderBy: this.__serializeOrderColumns(ctx),
      alias: this._alias,
    };

    return ctx.serialize(this._type, q, () => this.__defaultSerialize(ctx, q));
  }

  /** Serializes the `ORDER BY` clause, or an empty string if none was set. */
  protected __serializeOrderColumns(ctx: SerializeContext): string {
    const arr: string[] = [];
    if (this._orderBy) {
      for (const t of this._orderBy) {
        const s = t._serialize(ctx);
        /* istanbul ignore else */
        if (s) arr.push(s);
      }
    }
    return ctx.serialize(SerializationType.SELECT_QUERY_ORDERBY, arr, () => {
      const s = printArray(arr);
      return s ? 'order by ' + s : '';
    });
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    return (
      'string_agg(' +
      o.field +
      ',' +
      ctx.anyToSQL(String(o.delimiter)) +
      (o.orderBy ? ' ' + o.orderBy : '') +
      ')' +
      (o.alias ? ' ' + o.alias : '')
    );
  }
}

/** Call and construct signatures of {@link StringAgg}. */
export interface StringAggCtor {
  /**
   * Creates a `STRING_AGG` aggregate.
   *
   * @param field - The column. A string is parsed as a {@link Field}.
   * @param delimiter - The text put between the values, written as a quoted string literal. Default: `,`.
   * @throws TypeError If `field` is a string that is not a column.
   */
  new (field: string | SqlElement, delimiter?: string): StringAgg;
  /**
   * Creates a `STRING_AGG` aggregate.
   *
   * @param field - The column. A string is parsed as a {@link Field}.
   * @param delimiter - The text put between the values, written as a quoted string literal. Default: `,`.
   * @throws TypeError If `field` is a string that is not a column.
   */
  (field: string | SqlElement, delimiter?: string): StringAgg;
  /** @internal */
  prototype: StringAgg;
}

/**
 * Creates a `STRING_AGG` aggregate. Callable with or without `new`.
 *
 * @see {@link StringAggCtor} for the parameters.
 */
export const StringAgg = function (
  this: StringAgg,
  field: string | SqlElement,
  delimiter?: string,
) {
  if (!(this instanceof StringAgg)) return new StringAgg(field, delimiter);
  SqlElement.call(this);
  this._field = typeof field === 'string' ? new Field(field) : field;
  this._delimiter = delimiter || ',';
} as StringAggCtor;

StringAgg.prototype = StringAggClass.prototype;
StringAgg.prototype.constructor = StringAgg;

/**
 * A `STRING_AGG` aggregate, written as
 * `string_agg(field,'delimiter' [order by ...]) [alias]`: the values of a column
 * across the grouped rows, joined into one string.
 *
 * Create one with {@link StringAgg}, with or without `new`.
 *
 * @example
 * ```ts
 * Select('country', StringAgg('name').delimiter(', ').as('names'))
 *   .from('customers')
 *   .groupBy('country');
 * // select country, string_agg(name,', ') names from customers group by country
 *
 * StringAgg('name').orderBy('-created_at').as('names_by_recency');
 * // string_agg(name,',' order by created_at desc) names_by_recency
 * ```
 */
export interface StringAgg extends StringAggClass {}
