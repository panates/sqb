import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

// Implementation class behind the exported `Coalesce`; the docs are on `export interface Coalesce`.
class CoalesceClass extends SqlElement {
  /** @internal */
  _expressions!: any[];
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.COALESCE_STATEMENT;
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

  /** Writes the expression, or nothing when it has no arguments. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    if (!this._expressions.length) return '';
    const q = {
      expressions: [] as any[],
    };
    for (const x of this._expressions) {
      q.expressions.push(ctx.anyToSQL(x));
    }

    return ctx.serialize(this._type, q, () => this.__defaultSerialize(ctx, q));
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    return (
      'coalesce(' +
      o.expressions.join(', ') +
      ')' +
      (this._alias ? ' ' + this._alias : '')
    );
  }
}

/** Call and construct signatures of {@link Coalesce}. */
export interface CoalesceCtor {
  /**
   * Creates a `COALESCE` expression.
   *
   * @param expressions - The arguments, in order: values or SQL elements. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  new (...expressions: any[]): Coalesce;
  /**
   * Creates a `COALESCE` expression.
   *
   * @param expressions - The arguments, in order: values or SQL elements. A string is written as a string literal, so wrap a column name in {@link Field}.
   */
  (...expressions: any[]): Coalesce;
  /** @internal */
  prototype: Coalesce;
}

/**
 * Creates a `COALESCE` expression. Callable with or without `new`.
 *
 * @see {@link CoalesceCtor} for the parameters.
 */
export const Coalesce = function (this: Coalesce, ...expressions: any[]) {
  if (!(this instanceof Coalesce)) return new Coalesce(...expressions);
  SqlElement.call(this);
  this._expressions = expressions;
} as CoalesceCtor;

Coalesce.prototype = CoalesceClass.prototype;
Coalesce.prototype.constructor = Coalesce;

/**
 * A `COALESCE` expression, written as `coalesce(expr1, expr2, ...) [alias]`: the
 * first argument that is not null. A string is written as a string literal, so wrap a column name in {@link Field}.
 *
 * Create one with {@link Coalesce}, with or without `new`.
 *
 * @example
 * ```ts
 * Select(Coalesce(Field('nick_name'), Field('given_name'), 'Unnamed').as('name'))
 *   .from('customers');
 * // select coalesce(nick_name, given_name, 'Unnamed') name from customers
 * ```
 */
export interface Coalesce extends CoalesceClass {}
