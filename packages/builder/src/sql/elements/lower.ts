import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

// Implementation class behind the exported `Lower`; the docs are on `export interface Lower`.
class LowerClass extends SqlElement {
  /** @internal */
  _expression: any;
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.LOWER_STATEMENT;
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
    return 'lower(' + o + ')' + (this._alias ? ' ' + this._alias : '');
  }
}

/** Call and construct signatures of {@link Lower}. */
export interface LowerCtor {
  /**
   * Creates a `LOWER` expression.
   *
   * @param expression - The argument: a value or an SQL element. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  new (expression: any): Lower;
  /**
   * Creates a `LOWER` expression.
   *
   * @param expression - The argument: a value or an SQL element. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  (expression: any): Lower;
  /** @internal */
  prototype: Lower;
}

/**
 * Creates a `LOWER` expression. Callable with or without `new`.
 *
 * @see {@link LowerCtor} for the parameters.
 */
export const Lower = function (this: Lower, expression: any) {
  if (!(this instanceof Lower)) return new Lower(expression);
  SqlElement.call(this);
  this._expression = expression;
} as LowerCtor;

Lower.prototype = LowerClass.prototype;
Lower.prototype.constructor = Lower;

/**
 * A `LOWER` expression, written as `lower(expr) [alias]`. A string is written as a string literal, so wrap a column name in {@link Field}.
 *
 * Create one with {@link Lower}, with or without `new`.
 *
 * @example
 * ```ts
 * Select(Lower(Field('email')).as('email_lc')).from('customers');
 * // select lower(email) email_lc from customers
 * ```
 */
export interface Lower extends LowerClass {}
