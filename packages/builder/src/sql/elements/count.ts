import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

// Implementation class behind the exported `Count`; the docs are on `export interface Count`.
class CountClass extends SqlElement {
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.COUNT_STATEMENT;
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

  /** Writes `count(*)` and the alias. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    return ctx.serialize(this._type, undefined, () =>
      this.__defaultSerialize(ctx, undefined),
    );
  }

  // noinspection JSUnusedLocalSymbols
  protected __defaultSerialize(
    /* eslint-disable-next-line */
    ctx: SerializeContext,
    /* eslint-disable-next-line */
    o: any,
  ): string {
    return 'count(*)' + (this._alias ? ' ' + this._alias : '');
  }
}

/** Call and construct signatures of {@link Count}. */
export interface CountCtor {
  /**
   * Creates a `count(*)` expression.
   */
  new (): Count;
  /**
   * Creates a `count(*)` expression.
   */
  (): Count;
  /** @internal */
  prototype: Count;
}

/**
 * Creates a `count(*)` expression. Callable with or without `new`.
 *
 * @see {@link CountCtor} for the parameters.
 */
export const Count = function (this: Count) {
  if (!(this instanceof Count)) return new Count();
  SqlElement.call(this);
} as CountCtor;

Count.prototype = CountClass.prototype;
Count.prototype.constructor = Count;

/**
 * A `count(*)` expression, written as `count(*) [alias]`.
 *
 * Create one with {@link Count}, with or without `new`.
 *
 * @example
 * ```ts
 * Select('country', Count().as('total')).from('customers').groupBy('country');
 * // select country, count(*) total from customers group by country
 * ```
 */
export interface Count extends CountClass {}
