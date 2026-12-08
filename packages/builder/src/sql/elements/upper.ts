import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

// Implementation class behind the exported `Upper`; the docs are on `export interface Upper`.
class UpperClass extends SqlElement {
  /** @internal */
  _expression: any;
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.UPPER_STATEMENT;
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
    return 'upper(' + o + ')' + (this._alias ? ' ' + this._alias : '');
  }
}

/** Call and construct signatures of {@link Upper}. */
export interface UpperCtor {
  /**
   * Creates an `UPPER` expression.
   *
   * @param expression - The argument: a value or an SQL element. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  new (expression: any): Upper;
  /**
   * Creates an `UPPER` expression.
   *
   * @param expression - The argument: a value or an SQL element. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  (expression: any): Upper;
  /** @internal */
  prototype: Upper;
}

/**
 * Creates an `UPPER` expression. Callable with or without `new`.
 *
 * @see {@link UpperCtor} for the parameters.
 */
export const Upper = function (this: Upper, expression: any) {
  if (!(this instanceof Upper)) return new Upper(expression);
  SqlElement.call(this);
  this._expression = expression;
} as UpperCtor;

Upper.prototype = UpperClass.prototype;
Upper.prototype.constructor = Upper;

/**
 * An `UPPER` expression, written as `upper(expr) [alias]`. A string is written as a string literal, so wrap a column name in {@link Field}.
 *
 * Create one with {@link Upper}, with or without `new`.
 *
 * @example
 * ```ts
 * Select(Upper(Field('email')).as('email_uc')).from('customers');
 * // select upper(email) email_uc from customers
 * ```
 */
export interface Upper extends UpperClass {}
