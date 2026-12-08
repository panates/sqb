import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { CompOperator } from './comp-operator.js';

/** A `LIKE` (case-sensitive pattern match) comparison. Construct via the exported {@link Like} factory rather than this class directly. */
class LikeClass extends CompOperator {
  _escape?: string;

  /** Serializes as `<left> like <right>`, coercing the pattern to a string; serializes to an empty string if the pattern is empty. The escape character, when given, travels on `o.escape` so a dialect extension can render it its own way. */
  __serialize(ctx: SerializeContext, o: any): string {
    if (!o.right.expression) return '';
    if (o.right && typeof o.right.expression !== 'string')
      o.right.expression = String(o.right.expression);
    if (this._escape != null) o.escape = this._escape;
    return ctx.serialize(this._type, o, (_ctx: SerializeContext, _o) =>
      this.__defaultSerialize(_ctx, _o),
    );
  }

  /**
   * `<left> like <right>`, plus `ESCAPE '<char>'` when an escape character
   * was given. Every dialect this package targets accepts the standard
   * `ESCAPE` clause, so it is rendered here rather than per dialect.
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

export interface LikeCtor {
  new (
    left: string | SqlElement,
    right?: string | SqlElement,
    options?: LikeOptions,
  ): Like;
  (
    left: string | SqlElement,
    right?: string | SqlElement,
    options?: LikeOptions,
  ): Like;
  prototype: Like;
}

/** Options shared by `Like`, `NotLike`, `ILike` and `NotILike`. */
export interface LikeOptions {
  /**
   * The escape character for the pattern, rendered as SQL's `ESCAPE '<char>'`
   * clause. Use it when the pattern escapes `%` or `_` so they match
   * literally: PostgreSQL treats a backslash that way by default, while
   * Oracle and the others match nothing until `ESCAPE` says so.
   */
  escape?: string;
}

/**
 * Creates a `LIKE` pattern-match comparison (`left like right`). Callable
 * with or without `new`.
 *
 * @param left - A `field[]` expression string (`[]` suffix marks it as an array field), or a {@link SqlElement}.
 * @param right - The pattern to match against (e.g. `'%john%'`), or a {@link SqlElement}.
 * @param options - `escape` sets the pattern's escape character (see {@link LikeOptions}).
 * @throws {@link TypeError} If `left` is a string that doesn't match the expected expression format, or `options.escape` is not a single character.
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
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as LikeCtor;

Like.prototype = LikeClass.prototype;
Like.prototype.constructor = Like;

export interface Like extends LikeClass {}
