import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Lt`; the docs are on `export interface Lt`.
class LtClass extends CompOperator {}

/** Call and construct signatures of {@link Lt}. */
export interface LtCtor {
  /**
   * Creates a `<` (less than) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right?: any): Lt;
  /**
   * Creates a `<` (less than) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right?: any): Lt;
  /** @internal */
  prototype: Lt;
}

/**
 * Creates a `<` (less than) comparison. Callable with or without `new`.
 *
 * @see {@link LtCtor} for the parameters.
 */
export const Lt = function (this: Lt, left: string | SqlElement, right?: any) {
  if (!(this instanceof Lt)) return new Lt(left, right);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.lt;
  this._symbol = '<';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as LtCtor;

Lt.prototype = LtClass.prototype;
Lt.prototype.constructor = Lt;

/**
 * A `<` (less than) comparison, written as `left < right`.
 *
 * Create one with {@link Lt}, with or without `new`. In a plain-object
 * condition, use the key `'column <'` or `'column lt'`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Lt('price', 100));
 * // select * from customers where price < 100
 *
 * Select().from('customers').where({ 'price <': 100, 'age lt': 18 });
 * // select * from customers where price < 100 and age < 18
 * ```
 */
export interface Lt extends LtClass {}
