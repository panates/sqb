import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Lte`; the docs are on `export interface Lte`.
class LteClass extends CompOperator {}

/** Call and construct signatures of {@link Lte}. */
export interface LteCtor {
  /**
   * Creates a `<=` (less than or equal) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right?: any): Lte;
  /**
   * Creates a `<=` (less than or equal) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right?: any): Lte;
  /** @internal */
  prototype: Lte;
}

/**
 * Creates a `<=` (less than or equal) comparison. Callable with or without `new`.
 *
 * @see {@link LteCtor} for the parameters.
 */
export const Lte = function (
  this: Lte,
  left: string | SqlElement,
  right?: any,
) {
  if (!(this instanceof Lte)) return new Lte(left, right);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.lte;
  this._symbol = '<=';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as LteCtor;

Lte.prototype = LteClass.prototype;
Lte.prototype.constructor = Lte;

/**
 * A `<=` (less than or equal) comparison, written as `left <= right`.
 *
 * Create one with {@link Lte}, with or without `new`. In a plain-object
 * condition, use the key `'column <='` or `'column lte'`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Lte('price', 100));
 * // select * from customers where price <= 100
 *
 * Select().from('customers').where({ 'price <=': 100, 'age lte': 18 });
 * // select * from customers where price <= 100 and age <= 18
 * ```
 */
export interface Lte extends LteClass {}
