import { JoinType } from '../../enums.js';
import type { Select } from '../select.js';
import { Join } from './join.js';
import type { Raw } from './raw.js';
import { TableName } from './table-name.js';

// Implementation class behind the exported `FullOuterJoin`; the docs are on `export interface FullOuterJoin`.
class FullOuterJoinClass extends Join {}

/** Call and construct signatures of {@link FullOuterJoin}. */
export interface FullOuterJoinCtor {
  /**
   * Creates a `FULL OUTER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  new (table: string | TableName | Select | Raw): FullOuterJoin;
  /**
   * Creates a `FULL OUTER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  (table: string | TableName | Select | Raw): FullOuterJoin;
  /** @internal */
  prototype: FullOuterJoin;
}

/**
 * Creates a `FULL OUTER JOIN` clause. Callable with or without `new`.
 *
 * @see {@link FullOuterJoinCtor} for the parameters.
 */
export const FullOuterJoin = function (
  this: FullOuterJoin,
  table: string | TableName | Select | Raw,
) {
  if (!(this instanceof FullOuterJoin)) return new FullOuterJoin(table);
  Join.call(this, JoinType.FULL_OUTER, table);
} as FullOuterJoinCtor;

FullOuterJoin.prototype = FullOuterJoinClass.prototype;
FullOuterJoin.prototype.constructor = FullOuterJoin;

/**
 * A `FULL OUTER JOIN` clause, written as `full outer join <table> [on <conditions>]`. The same
 * as {@link Join} with `JoinType.FULL_OUTER`.
 *
 * Create one with {@link FullOuterJoin}, with or without `new`, add conditions with
 * {@link Join.on | on()}, and pass it to {@link Select.join}.
 */
export interface FullOuterJoin extends FullOuterJoinClass {}
