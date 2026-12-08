import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Is`; the docs are on `export interface Is`.
class IsClass extends CompOperator {}

/** Call and construct signatures of {@link Is}. */
export interface IsCtor {
  /**
   * Creates an `IS` comparison, usually against `null`, `true` or `false`.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right?: any): Is;
  /**
   * Creates an `IS` comparison, usually against `null`, `true` or `false`.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The value or {@link SqlElement} to compare with.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right?: any): Is;
  /** @internal */
  prototype: Is;
}

/**
 * Creates an `IS` comparison, usually against `null`, `true` or `false`. Callable with or without `new`.
 *
 * @see {@link IsCtor} for the parameters.
 */
export const Is = function (this: Is, left: string | SqlElement, right?: any) {
  if (!(this instanceof Is)) return new Is(left, right);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.is;
  this._symbol = 'is';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as IsCtor;

Is.prototype = IsClass.prototype;
Is.prototype.constructor = Is;

/**
 * An `IS` comparison, usually against `null`, `true` or `false`, written as `left is right`.
 *
 * Create one with {@link Is}, with or without `new`. In a plain-object
 * condition, use the key `'column is'`.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Is('deleted_at', null));
 * // select * from customers where deleted_at is null
 *
 * Select().from('customers').where({ 'deleted_at is': null });
 * // select * from customers where deleted_at is null
 * ```
 */
export interface Is extends IsClass {}
