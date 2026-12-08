import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Gte`; the docs are on `export interface Gte`.
class GteClass extends CompOperator {}

/** Call and construct signatures of {@link Gte}. */
export interface GteCtor {
  /**
   * Creates a `>=` (greater than or equal) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right?: any): Gte;
  /**
   * Creates a `>=` (greater than or equal) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right?: any): Gte;
  /** @internal */
  prototype: Gte;
}

/**
 * Creates a `>=` (greater than or equal) comparison. Callable with or without `new`.
 *
 * @see {@link GteCtor} for the parameters.
 */
export const Gte = function (
  this: Gte,
  left: string | SqlElement,
  right?: any,
) {
  if (!(this instanceof Gte)) return new Gte(left, right);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.gte;
  this._symbol = '>=';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as GteCtor;

Gte.prototype = GteClass.prototype;
Gte.prototype.constructor = Gte;

/**
 * A `>=` (greater than or equal) comparison, written as `left >= right`.
 *
 * Create one with {@link Gte}, with or without `new`. In a plain-object
 * condition, use the key `'column >='` or `'column gte'`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Gte('age', 18));
 * // select * from customers where age >= 18
 *
 * Select().from('customers').where({ 'age >=': 18, 'price gte': 100 });
 * // select * from customers where age >= 18 and price >= 100
 * ```
 */
export interface Gte extends GteClass {}
