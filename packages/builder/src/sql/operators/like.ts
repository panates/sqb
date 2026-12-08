import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Like`; the docs are on `export interface Like`.
class LikeClass extends CompOperator {
  /** @internal */
  _escape?: string;

  /**
   * Passes the comparison to `ctx.serialize()`. The escape character, when
   * given, travels on `o.escape` so a dialect extension can render it its
   * own way.
   * @internal
   */
  __serialize(ctx: SerializeContext, o: any): string {
    if (typeof o.right.expression !== 'string')
      o.right.expression = String(o.right.expression);
    if (this._escape != null) o.escape = this._escape;
    return ctx.serialize(this._type, o, (_ctx: SerializeContext, _o) =>
      this.__defaultSerialize(_ctx, _o),
    );
  }

  /* Every dialect this package targets accepts the standard `ESCAPE` clause,
     so it is rendered here rather than per dialect. */
  /**
   * `<left> like <right>`, plus `ESCAPE '<char>'` when an escape character
   * was given.
   * @internal
   */
  __defaultSerialize(ctx: SerializeContext, o: any): string {
    const out = super.__defaultSerialize(ctx, o);
    /* The escape character is quoted by the dialect, not here. Doubling the
       quote is standard SQL but wrong on MySQL and MariaDB, where a backslash
       escapes the next character inside a literal - and a backslash is exactly
       what an escape character usually is, so `escape '\'` left the literal
       open and the server rejected the statement. */
    return o.escape == null
      ? out
      : out + ' escape ' + ctx.anyToSQL(String(o.escape));
  }
}

/** Call and construct signatures of {@link Like}. */
export interface LikeCtor {
  /**
   * Creates a `LIKE` comparison.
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
  ): Like;
  /**
   * Creates a `LIKE` comparison.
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
  ): Like;
  /** @internal */
  prototype: Like;
}

/** Options of {@link Like}, {@link NotLike}, {@link ILike} and {@link NotILike}. */
export interface LikeOptions {
  /**
   * The escape character of the pattern, written as SQL's `ESCAPE '<char>'`
   * clause. Must be a single character. Use it when the pattern escapes `%`
   * or `_` so they match literally: PostgreSQL treats a backslash that way
   * by default, while Oracle and the others need `ESCAPE`.
   */
  escape?: string;
}

/**
 * Creates a `LIKE` pattern comparison. Callable with or without `new`.
 *
 * @see {@link LikeCtor} for the parameters.
 */
export const Like = function (
  this: Like,
  left: string | SqlElement,
  right?: string | SqlElement,
  options?: LikeOptions,
) {
  if (!(this instanceof Like)) return new Like(left, right, options);
  CompOperator.call(this, left, right);
  if (options?.escape != null) {
    if (typeof options.escape !== 'string' || [...options.escape].length !== 1)
      throw new TypeError(
        'LIKE escape must be a single character, got ' +
          JSON.stringify(options.escape),
      );
    this._escape = options.escape;
  }
  this._operatorType = OperatorType.like;
  this._symbol = 'like';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?$/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as LikeCtor;

Like.prototype = LikeClass.prototype;
Like.prototype.constructor = Like;

/**
 * A `LIKE` pattern comparison, written as `left like right`, followed by
 * `escape '<char>'` when {@link LikeOptions.escape} is set.
 *
 * Create one with {@link Like}, with or without `new`. In a plain-object
 * condition, use the key `'column like'`. The object form cannot set an escape
 * character.
 *
 * @example
 * ```ts
 * Select().from('customers').where(Like('name', 'John%'));
 * // select * from customers where name like 'John%'
 *
 * Select().from('customers').where({ 'name like': 'John%' });
 * // select * from customers where name like 'John%'
 *
 * Select().from('products').where(Like('code', 'A!_%', { escape: '!' }));
 * // select * from products where code like 'A!_%' escape '!'
 * ```
 */
export interface Like extends LikeClass {}
