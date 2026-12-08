import { JoinType } from '../../enums.js';
import type { Select } from '../select.js';
import { Join } from './join.js';
import type { Raw } from './raw.js';
import { TableName } from './table-name.js';

// Implementation class behind the exported `RightJoin`; the docs are on `export interface RightJoin`.
class RightJoinClass extends Join {}

/** Call and construct signatures of {@link RightJoin}. */
export interface RightJoinCtor {
  /**
   * Creates a `RIGHT JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  new (table: string | TableName | Select | Raw): RightJoin;
  /**
   * Creates a `RIGHT JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  (table: string | TableName | Select | Raw): RightJoin;
  /** @internal */
  prototype: RightJoin;
}

/**
 * Creates a `RIGHT JOIN` clause. Callable with or without `new`.
 *
 * @see {@link RightJoinCtor} for the parameters.
 */
export const RightJoin = function (
  this: RightJoin,
  table: string | TableName | Select | Raw,
) {
  if (!(this instanceof RightJoin)) return new RightJoin(table);
  Join.call(this, JoinType.RIGHT, table);
} as RightJoinCtor;

RightJoin.prototype = RightJoinClass.prototype;
RightJoin.prototype.constructor = RightJoin;

/**
 * A `RIGHT JOIN` clause, written as `right join <table> [on <conditions>]`. The same
 * as {@link Join} with `JoinType.RIGHT`.
 *
 * Create one with {@link RightJoin}, with or without `new`, add conditions with
 * {@link Join.on | on()}, and pass it to {@link Select.join}.
 */
export interface RightJoin extends RightJoinClass {}
