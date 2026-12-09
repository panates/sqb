import { JoinType } from '../../enums.js';
import type { Select } from '../select.js';
import { Join } from './join.js';
import type { Raw } from './raw.js';
import { TableName } from './table-name.js';

// Implementation class behind the exported `CrossJoin`; the docs are on `export interface CrossJoin`.
class CrossJoinClass extends Join {}

/** Call and construct signatures of {@link CrossJoin}. */
export interface CrossJoinCtor {
  /**
   * Creates a `CROSS JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  new (table: string | TableName | Select | Raw): CrossJoin;
  /**
   * Creates a `CROSS JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  (table: string | TableName | Select | Raw): CrossJoin;
  /** @internal */
  prototype: CrossJoin;
}

/**
 * Creates a `CROSS JOIN` clause. Callable with or without `new`.
 *
 * @see {@link CrossJoinCtor} for the parameters.
 */
export const CrossJoin = function (
  this: CrossJoin,
  table: string | TableName | Select | Raw,
) {
  if (!(this instanceof CrossJoin)) return new CrossJoin(table);
  Join.call(this, JoinType.CROSS, table);
} as CrossJoinCtor;

CrossJoin.prototype = CrossJoinClass.prototype;
CrossJoin.prototype.constructor = CrossJoin;

/**
 * A `CROSS JOIN` clause, written as `cross join <table> [on <conditions>]`. The same
 * as {@link Join} with `JoinType.CROSS`.
 *
 * Create one with {@link CrossJoin}, with or without `new`, add conditions with
 * {@link Join.on | on()}, and pass it to {@link Select.join}.
 *
 * @example
 * ```ts
 * Select().from('t1').join(CrossJoin('t2'));
 * // select * from t1 cross join t2
 * ```
 */
export interface CrossJoin extends CrossJoinClass {}
