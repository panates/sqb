import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { ILike } from './i-like.js';
import type { LikeOptions } from './like.js';

// Implementation class behind the exported `NotILike`; the docs are on `export interface NotILike`.
class NotILikeClass extends ILike {}

/** Call and construct signatures of {@link NotILike}. */
export interface NotILikeCtor {
  /**
   * Creates a case-insensitive `NOT ILIKE` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The pattern, such as `'john%'`, or a {@link SqlElement}. `''` is an empty-string pattern, written as `''`; it matches only an empty value.
   * @param options - Options. `escape` sets the escape character of the pattern.
   * @throws TypeError If `left` is a string that is not a column name, or `options.escape` is not a single character.
   */
  new (
    left: string | SqlElement,
    right?: string | SqlElement,
    options?: LikeOptions,
  ): NotILike;
  /**
   * Creates a case-insensitive `NOT ILIKE` comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The pattern, such as `'john%'`, or a {@link SqlElement}. `''` is an empty-string pattern, written as `''`; it matches only an empty value.
   * @param options - Options. `escape` sets the escape character of the pattern.
   * @throws TypeError If `left` is a string that is not a column name, or `options.escape` is not a single character.
   */
  (
    left: string | SqlElement,
    right?: string | SqlElement,
    options?: LikeOptions,
  ): NotILike;
  /** @internal */
  prototype: NotILike;
}

/**
 * Creates a case-insensitive `NOT ILIKE` pattern comparison. Callable with or without `new`.
 *
 * @see {@link NotILikeCtor} for the parameters.
 */
export const NotILike = function (
  this: NotILike,
  left: string | SqlElement,
  right?: string | SqlElement,
  options?: LikeOptions,
) {
  if (!(this instanceof NotILike)) return new NotILike(left, right, options);
  ILike.call(this, left, right, options);
  this._operatorType = OperatorType.notILike;
  this._symbol = 'not ilike';
} as NotILikeCtor;

NotILike.prototype = NotILikeClass.prototype;
NotILike.prototype.constructor = NotILike;

/**
 * A case-insensitive `NOT ILIKE` pattern comparison, written as `left not ilike right`, followed by
 * `escape '<char>'` when {@link LikeOptions.escape} is set.
 *
 * `NOT ILIKE` is not standard SQL; see {@link ILike}.
 *
 * Create one with {@link NotILike}, with or without `new`. In a plain-object
 * condition, use the key `'column !ilike'`, `'column notILike'` or `'column nilike'`. The object form cannot set an escape
 * character.
 *
 * @example
 * ```ts
 * Select().from('customers').where(NotILike('name', 'john%'));
 * // select * from customers where name not ilike 'john%'
 *
 * Select().from('customers').where({ 'name !ilike': 'john%' });
 * // select * from customers where name not ilike 'john%'
 * ```
 */
export interface NotILike extends NotILikeClass {}
