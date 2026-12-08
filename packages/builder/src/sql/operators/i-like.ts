import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { CompOperator } from './comp-operator.js';
import { Like, type LikeOptions } from './like.js';

// Implementation class behind the exported `ILike`; the docs are on `export interface ILike`.
class ILikeClass extends Like {}

/** Call and construct signatures of {@link ILike}. */
export interface ILikeCtor {
  /**
   * Creates a case-insensitive `ILIKE` comparison.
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
  ): ILike;
  /**
   * Creates a case-insensitive `ILIKE` comparison.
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
  ): ILike;
  /** @internal */
  prototype: ILike;
}

/**
 * Creates a case-insensitive `ILIKE` pattern comparison. Callable with or without `new`.
 *
 * @see {@link ILikeCtor} for the parameters.
 */
export const ILike = function (
  this: ILike,
  left: string | SqlElement,
  right?: string | SqlElement,
  options?: LikeOptions,
) {
  if (!(this instanceof ILike)) return new ILike(left, right, options);
  CompOperator.call(this, left, right);
  if (options?.escape != null) {
    if (typeof options.escape !== 'string' || [...options.escape].length !== 1)
      throw new TypeError(
        'LIKE escape must be a single character, got ' +
          JSON.stringify(options.escape),
      );
    this._escape = options.escape;
  }
  this._operatorType = OperatorType.iLike;
  this._symbol = 'ilike';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?$/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as ILikeCtor;

ILike.prototype = ILikeClass.prototype;
ILike.prototype.constructor = ILike;

/**
 * A case-insensitive `ILIKE` pattern comparison, written as `left ilike right`, followed by
 * `escape '<char>'` when {@link LikeOptions.escape} is set.
 *
 * `ILIKE` is not standard SQL. PostgreSQL supports it. No SQB dialect
 * rewrites it, so it is written as `ilike` for every database.
 *
 * Create one with {@link ILike}, with or without `new`. In a plain-object
 * condition, use the key `'column ilike'`. The object form cannot set an escape
 * character.
 *
 * @example
 * ```ts
 * Select().from('customers').where(ILike('name', 'john%'));
 * // select * from customers where name ilike 'john%'
 *
 * Select().from('customers').where({ 'name ilike': 'john%' });
 * // select * from customers where name ilike 'john%'
 * ```
 */
export interface ILike extends ILikeClass {}
