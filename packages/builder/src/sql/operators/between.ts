import { OperatorType } from '../../enums.js';
import type { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { isRaw, isSqlElement } from '../../type-guards.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Between`; the docs are on `export interface Between`.
class BetweenClass extends CompOperator {
  /** Writes the comparison as `<left> between <low> and <high>`. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const left = this.__serializeItem(ctx, this._left);
    if (this._isArray) left.isArray = true;
    /* A Raw is the whole range (`1 and 5`) and is written once. */
    const right = isRaw(this._right)
      ? this.__serializeItem(ctx, this._right, true)
      : [
          this.__serializeItem(ctx, this._right[0], true),
          this.__serializeItem(ctx, this._right[1], true),
        ];
    const o: any = {
      operatorType: this._operatorType,
      symbol: this._symbol,
      left,
      right,
    };
    return this.__serialize(ctx, o);
  }

  /**
   * Default fallback: `<left.expression> <symbol> <low.expression> and <high.expression>`.
   * @internal
   */
  __defaultSerialize(ctx: SerializeContext, o: any) {
    if (!Array.isArray(o.right))
      return o.left.expression + ' ' + o.symbol + ' ' + o.right.expression;
    return (
      o.left.expression +
      ' ' +
      o.symbol +
      ' ' +
      o.right[0].expression +
      ' and ' +
      o.right[1].expression
    );
  }
}

/** Call and construct signatures of {@link Between}. */
export interface BetweenCtor {
  /**
   * Creates a `BETWEEN` comparison from a `[low, high]` array or a single element.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The `[low, high]` bounds. A one-element array uses its value for both bounds. The array is copied, not changed. A `Raw` is the whole range, such as `Raw('1 and 5')`, and is written once. Any other single SQL element throws a `TypeError`.
   * @throws TypeError If `left` is a string that is not a column name, `right` is an empty array, or `right` is a single SQL element other than a `Raw`.
   */
  new (left: string | SqlElement, right: any[] | SqlElement): Between;
  /**
   * Creates a `BETWEEN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right1 - The low bound.
   * @param right2 - The high bound. When it is `null` or `undefined`, a plain `right1` value is used for both bounds, a `Raw` `right1` is written once as the whole range, and any other SQL element throws a `TypeError`.
   * @throws TypeError If `left` is a string that is not a column name, or `right2` is missing and `right1` is a SQL element other than a `Raw`.
   */
  new (left: string | SqlElement, right1: any, right2: any): Between;
  /**
   * Creates a `BETWEEN` comparison from a `[low, high]` array or a single element.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The `[low, high]` bounds. A one-element array uses its value for both bounds. The array is copied, not changed. A `Raw` is the whole range, such as `Raw('1 and 5')`, and is written once. Any other single SQL element throws a `TypeError`.
   * @throws TypeError If `left` is a string that is not a column name, `right` is an empty array, or `right` is a single SQL element other than a `Raw`.
   */
  (left: string | SqlElement, right: any[] | SqlElement): Between;
  /**
   * Creates a `BETWEEN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right1 - The low bound.
   * @param right2 - The high bound. When it is `null` or `undefined`, a plain `right1` value is used for both bounds, a `Raw` `right1` is written once as the whole range, and any other SQL element throws a `TypeError`.
   * @throws TypeError If `left` is a string that is not a column name, or `right2` is missing and `right1` is a SQL element other than a `Raw`.
   */
  (left: string | SqlElement, right1: any, right2: any): Between;
  /** @internal */
  prototype: Between;
}

/**
 * Creates a `BETWEEN` range comparison. Callable with or without `new`.
 *
 * @see {@link BetweenCtor} for the parameters.
 */
export const Between = function (
  this: Between,
  left: string | SqlElement,
  right1: any,
  right2: any,
) {
  if (!(this instanceof Between)) return new Between(left, right1, right2);
  let right: any;
  if (Array.isArray(right1)) {
    if (!right1.length)
      throw new TypeError('Between needs a [low, high] array, got []');
    /* Copied, so the caller's array is left as it was. */
    right = [right1[0], right1[1] == null ? right1[0] : right1[1]];
  } else if (right2 == null && isSqlElement(right1)) {
    /* A Raw is the whole range (`1 and 5`). Any other element alone would be
       written twice, as `x between :p and :p`, so it is refused. */
    if (!isRaw(right1))
      throw new TypeError(
        'Between needs two bounds, as Between(x, low, high) or Between(x, [low, high]); ' +
          'a single SQL element is accepted only as a Raw range',
      );
    right = right1;
  } else right = [right1, right2 == null ? right1 : right2];
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.between;
  this._symbol = 'between';
} as BetweenCtor;

Between.prototype = BetweenClass.prototype;
Between.prototype.constructor = Between;

/**
 * A `BETWEEN` range comparison, written as `left between low and high`.
 *
 * Create one with {@link Between}, with or without `new`. In a plain-object
 * condition, use the key `'column between'` or `'column btw'` with a `[low, high]` array.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Between('id', 10, 20));
 * // select * from customers where id between 10 and 20
 *
 * Between('id', [10, 20]); // the same, with an array
 * Between('id', [10]); // id between 10 and 10
 * Between('id', Raw('10 and 20')); // id between 10 and 20
 *
 * Select().from('customers').where({ 'id between': [10, 20], 'age btw': [18, 30] });
 * // select * from customers where id between 10 and 20 and age between 18 and 30
 * ```
 */
export interface Between extends BetweenClass {}
