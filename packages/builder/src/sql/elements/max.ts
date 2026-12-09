import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

// Implementation class behind the exported `Max`; the docs are on `export interface Max`.
class MaxClass extends SqlElement {
  /** @internal */
  _expression: any;
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.MAX_STATEMENT;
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
    return 'max(' + o + ')' + (this._alias ? ' ' + this._alias : '');
  }
}

/** Call and construct signatures of {@link Max}. */
export interface MaxCtor {
  /**
   * Creates a `MAX` aggregate.
   *
   * @param expression - The argument: a value or an SQL element. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  new (expression: any): Max;
  /**
   * Creates a `MAX` aggregate.
   *
   * @param expression - The argument: a value or an SQL element. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  (expression: any): Max;
  /** @internal */
  prototype: Max;
}

/**
 * Creates a `MAX` aggregate. Callable with or without `new`.
 *
 * @see {@link MaxCtor} for the parameters.
 */
export const Max = function (this: Max, expression: any) {
  if (!(this instanceof Max)) return new Max(expression);
  SqlElement.call(this);
  this._expression = expression;
} as MaxCtor;

Max.prototype = MaxClass.prototype;
Max.prototype.constructor = Max;

/**
 * A `MAX` aggregate, written as `max(expr) [alias]`. A string is written as a string literal, so wrap a column name in {@link Field}.
 *
 * Create one with {@link Max}, with or without `new`.
 *
 * @example
 * ```ts
 * Select('country', Max(Field('age')).as('oldest')).from('customers').groupBy('country');
 * // select country, max(age) oldest from customers group by country
 * ```
 */
export interface Max extends MaxClass {}
