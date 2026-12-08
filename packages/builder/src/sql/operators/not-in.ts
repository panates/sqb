import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { In } from './in.js';

// Implementation class behind the exported `NotIn`; the docs are on `export interface NotIn`.
class NotInClass extends In {}

/** Call and construct signatures of {@link NotIn}. */
export interface NotInCtor {
  /**
   * Creates a `NOT IN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The values, or a {@link SqlElement} such as a sub-query. A single value that is not an array is wrapped in one.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right: any[] | SqlElement): NotIn;
  /**
   * Creates a `NOT IN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The values, or a {@link SqlElement} such as a sub-query. A single value that is not an array is wrapped in one.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right: any[] | SqlElement): NotIn;
  /** @internal */
  prototype: NotIn;
}

/**
 * Creates a `NOT IN (...)` comparison. Callable with or without `new`.
 *
 * @see {@link NotInCtor} for the parameters.
 */
export const NotIn = function (
  this: NotIn,
  left: string | SqlElement,
  right: any[],
) {
  if (!(this instanceof NotIn)) return new NotIn(left, right);
  In.call(this, left, right);
  this._operatorType = OperatorType.notIn;
  this._symbol = 'not in';
} as NotInCtor;

NotIn.prototype = NotInClass.prototype;
NotIn.prototype.constructor = NotIn;

/**
 * A `NOT IN (...)` list comparison, written as `left not in (values)`. An empty
 * list is written as `1=1` (always true).
 *
 * Create one with {@link NotIn}, with or without `new`. In a plain-object
 * condition, use the key `'column !in'`, `'column notIn'` or `'column nin'`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(NotIn('id', [1, 2, 3]));
 * // select * from customers where id not in (1,2,3)
 *
 * Select().from('customers').where({ 'status !in': ['deleted', 'banned'], 'id notIn': [1, 2] });
 * // select * from customers where status not in ('deleted','banned') and id not in (1,2)
 * ```
 */
export interface NotIn extends NotInClass {}
