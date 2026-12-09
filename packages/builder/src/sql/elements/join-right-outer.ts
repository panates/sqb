import { JoinType } from '../../enums.js';
import type { Select } from '../select.js';
import { Join } from './join.js';
import type { Raw } from './raw.js';
import { TableName } from './table-name.js';

// Implementation class behind the exported `RightOuterJoin`; the docs are on `export interface RightOuterJoin`.
class RightOuterJoinClass extends Join {}

/** Call and construct signatures of {@link RightOuterJoin}. */
export interface RightOuterJoinCtor {
  /**
   * Creates a `RIGHT OUTER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  new (table: string | TableName | Select | Raw): RightOuterJoin;
  /**
   * Creates a `RIGHT OUTER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  (table: string | TableName | Select | Raw): RightOuterJoin;
  /** @internal */
  prototype: RightOuterJoin;
}

/**
 * Creates a `RIGHT OUTER JOIN` clause. Callable with or without `new`.
 *
 * @see {@link RightOuterJoinCtor} for the parameters.
 */
export const RightOuterJoin = function (
  this: RightOuterJoin,
  table: string | TableName | Select | Raw,
) {
  if (!(this instanceof RightOuterJoin)) return new RightOuterJoin(table);
  Join.call(this, JoinType.RIGHT_OUTER, table);
} as RightOuterJoinCtor;

RightOuterJoin.prototype = RightOuterJoinClass.prototype;
RightOuterJoin.prototype.constructor = RightOuterJoin;

/**
 * A `RIGHT OUTER JOIN` clause, written as `right outer join <table> [on <conditions>]`. The same
 * as {@link Join} with `JoinType.RIGHT_OUTER`.
 *
 * Create one with {@link RightOuterJoin}, with or without `new`, add conditions with
 * {@link Join.on | on()}, and pass it to {@link Select.join}.
 */
export interface RightOuterJoin extends RightOuterJoinClass {}
