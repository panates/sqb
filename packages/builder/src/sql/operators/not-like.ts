import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { Like, type LikeOptions } from './like.js';

// Implementation class behind the exported `NotLike`; the docs are on `export interface NotLike`.
class NotLikeClass extends Like {}

/** Call and construct signatures of {@link NotLike}. */
export interface NotLikeCtor {
  /**
   * Creates a `NOT LIKE` comparison.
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
  ): NotLike;
  /**
   * Creates a `NOT LIKE` comparison.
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
  ): NotLike;
  /** @internal */
  prototype: NotLike;
}

/**
 * Creates a `NOT LIKE` pattern comparison. Callable with or without `new`.
 *
 * @see {@link NotLikeCtor} for the parameters.
 */
export const NotLike = function (
  this: NotLike,
  left: string | SqlElement,
  right?: string | SqlElement,
  options?: LikeOptions,
) {
  if (!(this instanceof NotLike)) return new NotLike(left, right, options);
  Like.call(this, left, right, options);
  this._operatorType = OperatorType.notLike;
  this._symbol = 'not like';
} as NotLikeCtor;

NotLike.prototype = NotLikeClass.prototype;
NotLike.prototype.constructor = NotLike;

/**
 * A `NOT LIKE` pattern comparison, written as `left not like right`, followed by
 * `escape '<char>'` when {@link LikeOptions.escape} is set.
 *
 * Create one with {@link NotLike}, with or without `new`. In a plain-object
 * condition, use the key `'column !like'`, `'column notLike'` or `'column nlike'`. The object form cannot set an escape
 * character.
 *
 * @example
 * ```ts
 * Select().from('customers').where(NotLike('name', 'John%'));
 * // select * from customers where name not like 'John%'
 *
 * Select().from('customers').where({ 'name !like': 'John%' });
 * // select * from customers where name not like 'John%'
 * ```
 */
export interface NotLike extends NotLikeClass {}
