import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { Like, type LikeOptions } from './like.js';

/** A `NOT LIKE` comparison. Construct via the exported {@link NotLike} factory rather than this class directly. */
class NotLikeClass extends Like {}

export interface NotLikeCtor {
  new (
    left: string | SqlElement,
    right?: string | SqlElement,
    options?: LikeOptions,
  ): NotLike;
  (
    left: string | SqlElement,
    right?: string | SqlElement,
    options?: LikeOptions,
  ): NotLike;
  prototype: NotLike;
}

/**
 * Creates a `NOT LIKE` comparison (`left not like right`). Callable with or
 * without `new`.
 *
 * @param left - A `field[]` expression string (`[]` suffix marks it as an array field), or a {@link SqlElement}.
 * @param right - The pattern to match against, or a {@link SqlElement}.
 * @param options - `escape` sets the pattern's escape character (see {@link LikeOptions}).
 * @throws {@link TypeError} If `left` is a string that doesn't match the expected expression format, or `options.escape` is not a single character.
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

export interface NotLike extends NotLikeClass {}
