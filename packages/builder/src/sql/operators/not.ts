import { OperatorType, SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { Operator } from '../operators/operator.js';

// Implementation class behind the exported `Not`; the docs are on `export interface Not`.
class NotClass extends Operator {
  /** @internal */
  declare _expression: SqlElement;

  get _type(): SerializationType {
    return SerializationType.NEGATIVE_EXPRESSION;
  }

  /** Writes `not <expression>`, or nothing when the expression is empty. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const expression: string = ctx.anyToSQL(this._expression);
    return ctx.serialize(this._type, expression, () =>
      expression ? 'not ' + expression : '',
    );
  }
}

/** Call and construct signatures of {@link Not}. */
export interface NotCtor {
  /**
   * Creates a negation.
   *
   * @param expression - The condition to negate.
   */
  new (expression: SqlElement): Not;
  /**
   * Creates a negation.
   *
   * @param expression - The condition to negate.
   */
  (expression: SqlElement): Not;
  /** @internal */
  prototype: Not;
}

/**
 * Creates a negation (`not <expression>`). Callable with or without `new`.
 *
 * @see {@link NotCtor} for the parameters.
 */
export const Not = function (this: Not, expression: SqlElement) {
  if (!(this instanceof Not)) return new Not(expression);
  Operator.call(this);
  this._operatorType = OperatorType.not;
  this._expression = expression;
} as NotCtor;

Not.prototype = NotClass.prototype;
Not.prototype.constructor = Not;

/**
 * A negation, written as `not <expression>`. The expression gets parentheses
 * only when it is a group ({@link And}, {@link Or}) or a sub-query; a single
 * comparison is written without them.
 *
 * Create one with {@link Not}, with or without `new`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Not(Eq('active', true)));
 * // select * from customers where not active = true
 *
 * Select().from('customers').where(Not(Or(Eq('a', 1), Eq('b', 2))));
 * // select * from customers where not (a = 1 or b = 2)
 * ```
 */
export interface Not extends NotClass {}
