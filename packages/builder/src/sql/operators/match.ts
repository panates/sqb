import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Match`; the docs are on `export interface Match`.
class MatchClass extends CompOperator {
  /** Extra arguments for the dialect, passed to serializer extensions as `customArgs`. */
  customArgs?: any;

  /**
   * Passes the comparison, with `customArgs`, to `ctx.serialize()`.
   * Written as `<left> = <right>` unless a dialect overrides it.
   * @internal
   */
  __serialize(ctx: SerializeContext, o: any): string {
    if (typeof o.right.expression !== 'string')
      o.right.expression = String(o.right.expression);
    o.customArgs = this.customArgs;
    return ctx.serialize(this._type, o, (_ctx: SerializeContext, _o) =>
      this.__defaultSerialize(_ctx, _o),
    );
  }
}

/** Call and construct signatures of {@link Match}. */
export interface MatchCtor {
  /**
   * Creates a match comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The search value, or a {@link SqlElement}. `''` is written as an empty string literal.
   * @param customArgs - Extra arguments for the dialect, such as the text search configuration on PostgreSQL or the FTS5 table on SQLite.
   * @throws TypeError If `left` is a string that is not a column name.
   */
  new (
    left: string | SqlElement,
    right?: string | SqlElement,
    customArgs?: any,
  ): Match;
  /**
   * Creates a match comparison.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The search value, or a {@link SqlElement}. `''` is written as an empty string literal.
   * @param customArgs - Extra arguments for the dialect, such as the text search configuration on PostgreSQL or the FTS5 table on SQLite.
   * @throws TypeError If `left` is a string that is not a column name.
   */
  (
    left: string | SqlElement,
    right?: string | SqlElement,
    customArgs?: any,
  ): Match;
  /** @internal */
  prototype: Match;
}

/**
 * Creates a dialect-defined match comparison. Callable with or without `new`.
 *
 * @see {@link MatchCtor} for the parameters.
 */
export const Match = function (
  this: Match,
  left: string | SqlElement,
  right?: string | SqlElement,
  customArgs?: any,
) {
  if (!(this instanceof Match)) return new Match(left, right, customArgs);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.match;
  this._symbol = '=';
  this.customArgs = customArgs;
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?$/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as MatchCtor;

Match.prototype = MatchClass.prototype;
Match.prototype.constructor = Match;

/**
 * A match comparison whose meaning the dialect decides, such as a full-text
 * search.
 *
 * Without a dialect override it is written as `left = right`.
 * `@sqb/postgres-dialect` writes `left @@ plainto_tsquery('<config>', right)`,
 * with `customArgs` as the text search configuration (default `simple`).
 * `@sqb/sqlite-dialect` writes an FTS5 lookup, with `customArgs` as the FTS5
 * table name; without it, `left MATCH right`.
 *
 * Create one with {@link Match}, with or without `new`. In a plain-object
 * condition, use the key `'column match'`.
 *
 * @example
 * ```ts
 * Select().from('articles').where(Match('body', 'search terms'));
 * // without a dialect: select * from articles where body = 'search terms'
 *
 * Select().from('articles').where({ 'body match': 'search terms' });
 * ```
 */
export interface Match extends MatchClass {}
