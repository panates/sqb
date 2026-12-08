import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Ne`; the docs are on `export interface Ne`.
class NeClass extends CompOperator {}

/** Call and construct signatures of {@link Ne}. */
export interface NeCtor {
  /**
   * Creates a `!=` (not equal) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right?: any): Ne;
  /**
   * Creates a `!=` (not equal) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right?: any): Ne;
  /** @internal */
  prototype: Ne;
}

/**
 * Creates a `!=` (not equal) comparison. Callable with or without `new`.
 *
 * @see {@link NeCtor} for the parameters.
 */
export const Ne = function (this: Ne, left: string | SqlElement, right?: any) {
  if (!(this instanceof Ne)) return new Ne(left, right);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.ne;
  this._symbol = '!=';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as NeCtor;

Ne.prototype = NeClass.prototype;
Ne.prototype.constructor = Ne;

/**
 * A `!=` (not equal) comparison, written as `left != right`.
 *
 * Create one with {@link Ne}, with or without `new`. In a plain-object
 * condition, use the key `'column !='` or `'column ne'`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Ne('id', 1));
 * // select * from customers where id != 1
 *
 * Select().from('customers').where({ 'name !=': 'John', 'age ne': 30 });
 * // select * from customers where name != 'John' and age != 30
 * ```
 */
export interface Ne extends NeClass {}
