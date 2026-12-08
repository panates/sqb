import { OperatorType } from '../../enums.js';
import type { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { isSqlElement } from '../../type-guards.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `In`; the docs are on `export interface In`.
class InClass extends CompOperator {
  /**
   * Writes the comparison as `<left> in (<list>)`. An empty list is written
   * as `1=0` (always false), or `1=1` for {@link NotIn} (always true),
   * because `IN ()` is not valid SQL. Called by `generate()`.
   */
  _serialize(ctx: SerializeContext): string {
    if (Array.isArray(this._right) && !this._right.length) {
      // Nothing can be IN an empty list (always false), and everything is
      // NOT IN an empty list (always true). Emit a self-contained literal
      // instead of dropping the condition, which would silently invert its
      // meaning into "no filter at all".
      return this._operatorType === OperatorType.notIn ? '1=1' : '1=0';
    }
    return super._serialize(ctx);
  }
}

/** Call and construct signatures of {@link In}. */
export interface InCtor {
  /**
   * Creates a `IN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The values, or a {@link SqlElement} such as a sub-query. A single value that is not an array is wrapped in one.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right: any[] | SqlElement): In;
  /**
   * Creates a `IN` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The values, or a {@link SqlElement} such as a sub-query. A single value that is not an array is wrapped in one.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right: any[] | SqlElement): In;
  /** @internal */
  prototype: In;
}

/**
 * Creates a `IN (...)` comparison. Callable with or without `new`.
 *
 * @see {@link InCtor} for the parameters.
 */
export const In = function (this: In, left: string | SqlElement, right: any[]) {
  if (!(this instanceof In)) return new In(left, right);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.in;
  this._symbol = 'in';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
  this._right = Array.isArray(right) || isSqlElement(right) ? right : [right];
} as InCtor;

In.prototype = InClass.prototype;
In.prototype.constructor = In;

/**
 * A `IN (...)` list comparison, written as `left in (values)`. An empty
 * list is written as `1=0` (always false).
 *
 * Create one with {@link In}, with or without `new`. In a plain-object
 * condition, use the key `'column in'`, or the bare column name with an array value.
 *
 * @example
 * ```ts
 * Select().from('customers').where(In('id', [1, 2, 3]));
 * // select * from customers where id in (1,2,3)
 *
 * Select().from('customers').where({ age: [18, 19], 'status in': ['active', 'trial'] });
 * // select * from customers where age in (18,19) and status in ('active','trial')
 * ```
 */
export interface In extends InClass {}
