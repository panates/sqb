import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';

/**
 * Base of every condition element: the comparisons ({@link CompOperator}),
 * the groups ({@link And}, {@link Or}) and {@link Not}. Conditions are used
 * in `where()`, `Join.on()` and `Case.when()`.
 */
export interface Operator extends SqlElement {
  /** @internal */
  _operatorType: OperatorType;
}

/** Call and construct signatures of {@link Operator}. */
export interface OperatorCtor {
  /**
   * Base constructor that operator elements call. Use a concrete operator
   * such as {@link Eq}, {@link And} or {@link Not} instead.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  new (): Operator;
  /**
   * Base constructor that operator elements call. Use a concrete operator
   * such as {@link Eq}, {@link And} or {@link Not} instead.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  (): Operator;
  /** @internal */
  prototype: Operator;
}

/**
 * Base of every condition element. Cannot be used on its own.
 *
 * @see {@link OperatorCtor} for the signatures.
 */
export const Operator = function (this: Operator) {
  if (!(this instanceof Operator)) return new Operator();
  if (this.constructor === Operator) {
    throw new TypeError('Operator is abstract and cannot be instantiated');
  }
  SqlElement.call(this);
} as OperatorCtor;

Operator.prototype = Object.create(SqlElement.prototype);
Operator.prototype.constructor = Operator;
