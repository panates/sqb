import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Gt`; the docs are on `export interface Gt`.
class GtClass extends CompOperator {}

/** Call and construct signatures of {@link Gt}. */
export interface GtCtor {
  /**
   * Creates a `>` (greater than) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right?: any): Gt;
  /**
   * Creates a `>` (greater than) comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right?: any): Gt;
  /** @internal */
  prototype: Gt;
}

/**
 * Creates a `>` (greater than) comparison. Callable with or without `new`.
 *
 * @see {@link GtCtor} for the parameters.
 */
export const Gt = function (this: Gt, left: string | SqlElement, right?: any) {
  if (!(this instanceof Gt)) return new Gt(left, right);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.gt;
  this._symbol = '>';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as GtCtor;

Gt.prototype = GtClass.prototype;
Gt.prototype.constructor = Gt;

/**
 * A `>` (greater than) comparison, written as `left > right`.
 *
 * Create one with {@link Gt}, with or without `new`. In a plain-object
 * condition, use the key `'column >'` or `'column gt'`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Gt('age', 18));
 * // select * from customers where age > 18
 *
 * Select().from('customers').where({ 'age >': 18, 'price gt': 100 });
 * // select * from customers where age > 18 and price > 100
 * ```
 */
export interface Gt extends GtClass {}
