import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { Is } from './is.js';

// Implementation class behind the exported `IsNot`; the docs are on `export interface IsNot`.
class IsNotClass extends Is {}

/** Call and construct signatures of {@link IsNot}. */
export interface IsNotCtor {
  /**
   * Creates an `IS NOT` comparison, usually against `null`, `true` or `false`.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right?: any): IsNot;
  /**
   * Creates an `IS NOT` comparison, usually against `null`, `true` or `false`.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right?: any): IsNot;
  /** @internal */
  prototype: IsNot;
}

/**
 * Creates an `IS NOT` comparison, usually against `null`, `true` or `false`. Callable with or without `new`.
 *
 * @see {@link IsNotCtor} for the parameters.
 */
export const IsNot = function (
  this: IsNot,
  left: string | SqlElement,
  right?: any,
) {
  if (!(this instanceof IsNot)) return new IsNot(left, right);
  Is.call(this, left, right);
  this._operatorType = OperatorType.isNot;
  this._symbol = 'is not';
} as IsNotCtor;

IsNot.prototype = IsNotClass.prototype;
IsNot.prototype.constructor = IsNot;

/**
 * An `IS NOT` comparison, usually against `null`, `true` or `false`, written as `left is not right`.
 *
 * Create one with {@link IsNot}, with or without `new`. In a plain-object
 * condition, use the key `'column !is'` or `'column isNot'`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(IsNot('deleted_at', null));
 * // select * from customers where deleted_at is not null
 *
 * Select().from('customers').where({ 'deleted_at !is': null });
 * // select * from customers where deleted_at is not null
 * ```
 */
export interface IsNot extends IsNotClass {}
