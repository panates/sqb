import { OperatorType } from '../../enums.js';
import type { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Between`; the docs are on `export interface Between`.
class BetweenClass extends CompOperator {
  /** Writes the comparison as `<left> between <low> and <high>`. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    if (!(this._right && this._right.length > 0)) return '';
    const left = this.__serializeItem(ctx, this._left);
    const right = [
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
   * Creates a `BETWEEN` comparison from a `[low, high]` array.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The `[low, high]` bounds. A one-element array uses its value for both bounds.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right: any[] | SqlElement): Between;
  /**
   * Creates a `BETWEEN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right1 - The low bound.
   * @param right2 - The high bound. When it is `null` or `undefined`, `right1` is used for both bounds.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right1: any, right2: any): Between;
  /**
   * Creates a `BETWEEN` comparison from a `[low, high]` array.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The `[low, high]` bounds. A one-element array uses its value for both bounds.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right: any[] | SqlElement): Between;
  /**
   * Creates a `BETWEEN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right1 - The low bound.
   * @param right2 - The high bound. When it is `null` or `undefined`, `right1` is used for both bounds.
   * @throws TypeError If `left` is a string that does not start with a column name.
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
  const right = Array.isArray(right1) ? right1 : [right1, right2];
  if (!(this instanceof Between)) return new Between(left, right);
  if (right && right[1] == null) right[1] = right[0];
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.between;
  this._symbol = 'between';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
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
 *
 * Select().from('customers').where({ 'id between': [10, 20], 'age btw': [18, 30] });
 * // select * from customers where id between 10 and 20 and age between 18 and 30
 * ```
 */
export interface Between extends BetweenClass {}
