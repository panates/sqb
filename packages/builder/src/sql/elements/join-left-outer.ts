import { JoinType } from '../../enums.js';
import type { Select } from '../select.js';
import { Join } from './join.js';
import type { Raw } from './raw.js';
import { TableName } from './table-name.js';

// Implementation class behind the exported `LeftOuterJoin`; the docs are on `export interface LeftOuterJoin`.
class LeftOuterJoinClass extends Join {}

/** Call and construct signatures of {@link LeftOuterJoin}. */
export interface LeftOuterJoinCtor {
  /**
   * Creates a `LEFT OUTER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  new (table: string | TableName | Select | Raw): LeftOuterJoin;
  /**
   * Creates a `LEFT OUTER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  (table: string | TableName | Select | Raw): LeftOuterJoin;
  /** @internal */
  prototype: LeftOuterJoin;
}

/**
 * Creates a `LEFT OUTER JOIN` clause. Callable with or without `new`.
 *
 * @see {@link LeftOuterJoinCtor} for the parameters.
 */
export const LeftOuterJoin = function (
  this: LeftOuterJoin,
  table: string | TableName | Select | Raw,
) {
  if (!(this instanceof LeftOuterJoin)) return new LeftOuterJoin(table);
  Join.call(this, JoinType.LEFT_OUTER, table);
} as LeftOuterJoinCtor;

LeftOuterJoin.prototype = LeftOuterJoinClass.prototype;
LeftOuterJoin.prototype.constructor = LeftOuterJoin;

/**
 * A `LEFT OUTER JOIN` clause, written as `left outer join <table> [on <conditions>]`. The same
 * as {@link Join} with `JoinType.LEFT_OUTER`.
 *
 * Create one with {@link LeftOuterJoin}, with or without `new`, add conditions with
 * {@link Join.on | on()}, and pass it to {@link Select.join}.
 */
export interface LeftOuterJoin extends LeftOuterJoinClass {}
