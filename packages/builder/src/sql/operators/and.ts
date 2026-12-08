import { OperatorType } from '../../enums.js';
import { LogicalOperator } from './logical-operator.js';

// Implementation class behind the exported `And`; the docs are on `export interface And`.
class AndClass extends LogicalOperator {
  /** @internal */
  _operatorType = OperatorType.and;
}

/** Call and construct signatures of {@link And}. */
export interface AndCtor {
  /**
   * Creates an `AND` group.
   *
   * @param items - The conditions; see {@link LogicalOperator.add} for the accepted forms.
   * @throws TypeError If a condition is not valid; see {@link LogicalOperator.add}.
   * @throws Error If an object key names an unknown operator.
   */
  new (...items: any[]): And;
  /**
   * Creates an `AND` group.
   *
   * @param items - The conditions; see {@link LogicalOperator.add} for the accepted forms.
   * @throws TypeError If a condition is not valid; see {@link LogicalOperator.add}.
   * @throws Error If an object key names an unknown operator.
   */
  (...items: any[]): And;
  /** @internal */
  prototype: And;
}

/**
 * Creates a group of conditions joined with `AND`. Callable with or without `new`.
 *
 * @see {@link AndCtor} for the parameters.
 */
export const And = function (this: And, ...items: any[]) {
  if (!(this instanceof And)) return new And(...items);
  LogicalOperator.call(this, ...items);
  this._operatorType = OperatorType.and;
} as AndCtor;

And.prototype = AndClass.prototype;
And.prototype.constructor = And;

/**
 * A group of conditions joined with `AND`. It is written in parentheses when
 * it is nested in another condition. The `where()` methods of the query
 * builders collect their conditions in an `And`.
 *
 * Create one with {@link And}, with or without `new`. In a plain-object
 * condition, use the key `and` (not case-sensitive) with an array of
 * conditions. See {@link LogicalOperator} for the accepted conditions.
 *
 * @example
 * ```ts
 * Select().from('customers').where(And(Eq('id', 1), Eq('id', 2)));
 * // select * from customers where (id = 1 and id = 2)
 *
 * Select().from('customers').where({ and: [{ id: 1 }, { id: 2 }] });
 * // select * from customers where (id = 1 and id = 2)
 * ```
 */
export interface And extends AndClass {}
