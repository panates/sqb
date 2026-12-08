import { OperatorType } from '../../enums.js';
import { LogicalOperator } from './logical-operator.js';

// Implementation class behind the exported `Or`; the docs are on `export interface Or`.
class OrClass extends LogicalOperator {}

/** Call and construct signatures of {@link Or}. */
export interface OrCtor {
  /**
   * Creates an `OR` group.
   *
   * @param items - The conditions; see {@link LogicalOperator.add} for the accepted forms.
   * @throws TypeError If a condition is not valid; see {@link LogicalOperator.add}.
   * @throws Error If an object key names an unknown operator.
   */
  new (...items: any[]): Or;
  /**
   * Creates an `OR` group.
   *
   * @param items - The conditions; see {@link LogicalOperator.add} for the accepted forms.
   * @throws TypeError If a condition is not valid; see {@link LogicalOperator.add}.
   * @throws Error If an object key names an unknown operator.
   */
  (...items: any[]): Or;
  /** @internal */
  prototype: Or;
}

/**
 * Creates a group of conditions joined with `OR`. Callable with or without `new`.
 *
 * @see {@link OrCtor} for the parameters.
 */
export const Or = function (this: Or, ...items: any[]) {
  if (!(this instanceof Or)) return new Or(...items);
  LogicalOperator.call(this, ...items);
  this._operatorType = OperatorType.or;
} as OrCtor;

Or.prototype = OrClass.prototype;
Or.prototype.constructor = Or;

/**
 * A group of conditions joined with `OR`. It is written in parentheses when it
 * is nested in another condition.
 *
 * Create one with {@link Or}, with or without `new`. In a plain-object
 * condition, use the key `or` (not case-sensitive) with an array of
 * conditions. See {@link LogicalOperator} for the accepted conditions.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Or(And(Eq('id', 1), Eq('id', 2)), Eq('id', 3)));
 * // select * from customers where ((id = 1 and id = 2) or id = 3)
 *
 * Select().from('customers').where({ or: [{ id: 1 }, { id: 2 }] });
 * // select * from customers where (id = 1 or id = 2)
 * ```
 */
export interface Or extends OrClass {}
