import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Eq`; the docs are on `export interface Eq`.
class EqClass extends CompOperator {}

/** Call and construct signatures of {@link Eq}. */
export interface EqCtor {
  /**
   * Creates an `=` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right: any): Eq;
  /**
   * Creates an `=` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right: any): Eq;
  /** @internal */
  prototype: Eq;
}

/**
 * Creates an `=` comparison. Callable with or without `new`.
 *
 * @see {@link EqCtor} for the parameters.
 */
export const Eq = function (this: Eq, left: string | SqlElement, right: any) {
  if (!(this instanceof Eq)) return new Eq(left, right);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.eq;
  this._symbol = '=';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  } else this._left = left;
  this._right = right;
} as EqCtor;

Eq.prototype = EqClass.prototype;
Eq.prototype.constructor = Eq;

/**
 * An `=` comparison, written as `left = right`.
 *
 * Create one with {@link Eq}, with or without `new`. In a plain-object
 * condition, use the key `'column'` (with a non-array value),
 * `'column ='` or `'column eq'`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Eq('id', 1));
 * // select * from customers where id = 1
 *
 * Select().from('customers').where({ id: 1, 'name =': 'John', 'age eq': 30 });
 * // select * from customers where id = 1 and name = 'John' and age = 30
 * ```
 */
export interface Eq extends EqClass {}
