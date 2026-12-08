import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { Between } from './between.js';

// Implementation class behind the exported `NotBetween`; the docs are on `export interface NotBetween`.
class NotBetweenClass extends Between {}

/** Call and construct signatures of {@link NotBetween}. */
export interface NotBetweenCtor {
  /**
   * Creates a `NOT BETWEEN` comparison from a `[low, high]` array.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The `[low, high]` bounds. A one-element array uses its value for both bounds.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right: any[] | SqlElement): NotBetween;
  /**
   * Creates a `NOT BETWEEN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right1 - The low bound.
   * @param right2 - The high bound. When it is `null` or `undefined`, `right1` is used for both bounds.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right1: any, right2: any): NotBetween;
  /**
   * Creates a `NOT BETWEEN` comparison from a `[low, high]` array.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The `[low, high]` bounds. A one-element array uses its value for both bounds.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right: any[] | SqlElement): NotBetween;
  /**
   * Creates a `NOT BETWEEN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right1 - The low bound.
   * @param right2 - The high bound. When it is `null` or `undefined`, `right1` is used for both bounds.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right1: any, right2: any): NotBetween;
  /** @internal */
  prototype: NotBetween;
}

/**
 * Creates a `NOT BETWEEN` range comparison. Callable with or without `new`.
 *
 * @see {@link NotBetweenCtor} for the parameters.
 */
export const NotBetween = function (
  this: NotBetween,
  left: string | SqlElement,
  right1: any,
  right2: any,
) {
  if (!(this instanceof NotBetween))
    return new NotBetween(left, right1, right2);
  Between.call(this, left, right1, right2);
  this._operatorType = OperatorType.notBetween;
  this._symbol = 'not between';
} as NotBetweenCtor;

NotBetween.prototype = NotBetweenClass.prototype;
NotBetween.prototype.constructor = NotBetween;

/**
 * A `NOT BETWEEN` range comparison, written as `left not between low and high`.
 *
 * Create one with {@link NotBetween}, with or without `new`. In a plain-object
 * condition, use the key `'column !between'`, `'column !btw'`, `'column notBetween'` or
 * `'column nbtw'` with a `[low, high]` array.
 *
 * @example
 * ```ts
 * Select().from('customers').where(NotBetween('id', 10, 20));
 * // select * from customers where id not between 10 and 20
 *
 * Select().from('customers').where({ 'id !between': [10, 20], 'age notBetween': [18, 30] });
 * // select * from customers where id not between 10 and 20 and age not between 18 and 30
 * ```
 */
export interface NotBetween extends NotBetweenClass {}
