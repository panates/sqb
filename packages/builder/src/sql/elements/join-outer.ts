import { JoinType } from '../../enums.js';
import type { Select } from '../select.js';
import { Join } from './join.js';
import type { Raw } from './raw.js';
import { TableName } from './table-name.js';

// Implementation class behind the exported `OuterJoin`; the docs are on `export interface OuterJoin`.
class OuterJoinClass extends Join {}

/** Call and construct signatures of {@link OuterJoin}. */
export interface OuterJoinCtor {
  /**
   * Creates a `OUTER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  new (table: string | TableName | Select | Raw): OuterJoin;
  /**
   * Creates a `OUTER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  (table: string | TableName | Select | Raw): OuterJoin;
  /** @internal */
  prototype: OuterJoin;
}

/**
 * Creates a `OUTER JOIN` clause. Callable with or without `new`.
 *
 * @see {@link OuterJoinCtor} for the parameters.
 */
export const OuterJoin = function (
  this: OuterJoin,
  table: string | TableName | Select | Raw,
) {
  if (!(this instanceof OuterJoin)) return new OuterJoin(table);
  Join.call(this, JoinType.OUTER, table);
} as OuterJoinCtor;

OuterJoin.prototype = OuterJoinClass.prototype;
OuterJoin.prototype.constructor = OuterJoin;

/**
 * A `OUTER JOIN` clause, written as `outer join <table> [on <conditions>]`. The same
 * as {@link Join} with `JoinType.OUTER`.
 *
 * Create one with {@link OuterJoin}, with or without `new`, add conditions with
 * {@link Join.on | on()}, and pass it to {@link Select.join}.
 */
export interface OuterJoin extends OuterJoinClass {}
