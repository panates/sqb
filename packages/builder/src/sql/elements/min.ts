import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

// Implementation class behind the exported `Min`; the docs are on `export interface Min`.
class MinClass extends SqlElement {
  /** @internal */
  _expression: any;
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.MIN_STATEMENT;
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

  /** Writes the expression, or nothing when it has no argument. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    if (!this._expression) return '';
    const q = ctx.anyToSQL(this._expression);

    return ctx.serialize(this._type, q, () => this.__defaultSerialize(ctx, q));
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    return 'min(' + o + ')' + (this._alias ? ' ' + this._alias : '');
  }
}

/** Call and construct signatures of {@link Min}. */
export interface MinCtor {
  /**
   * Creates a `MIN` aggregate.
   *
   * @param expression - The argument: a value or an SQL element. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  new (expression: any): Min;
  /**
   * Creates a `MIN` aggregate.
   *
   * @param expression - The argument: a value or an SQL element. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  (expression: any): Min;
  /** @internal */
  prototype: Min;
}

/**
 * Creates a `MIN` aggregate. Callable with or without `new`.
 *
 * @see {@link MinCtor} for the parameters.
 */
export const Min = function (this: Min, expression: any) {
  if (!(this instanceof Min)) return new Min(expression);
  SqlElement.call(this);
  this._expression = expression;
} as MinCtor;

Min.prototype = MinClass.prototype;
Min.prototype.constructor = Min;

/**
 * A `MIN` aggregate, written as `min(expr) [alias]`. A string is written as a string literal, so wrap a column name in {@link Field}.
 *
 * Create one with {@link Min}, with or without `new`.
 *
 * @example
 * ```ts
 * Select('country', Min(Field('age')).as('youngest')).from('customers').groupBy('country');
 * // select country, min(age) youngest from customers group by country
 * ```
 */
export interface Min extends MinClass {}
