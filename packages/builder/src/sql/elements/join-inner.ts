import { JoinType } from '../../enums.js';
import type { Select } from '../select.js';
import { Join } from './join.js';
import type { Raw } from './raw.js';
import { TableName } from './table-name.js';

// Implementation class behind the exported `InnerJoin`; the docs are on `export interface InnerJoin`.
class InnerJoinClass extends Join {}

/** Call and construct signatures of {@link InnerJoin}. */
export interface InnerJoinCtor {
  /**
   * Creates a `INNER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  new (table: string | TableName | Select | Raw): InnerJoin;
  /**
   * Creates a `INNER JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  (table: string | TableName | Select | Raw): InnerJoin;
  /** @internal */
  prototype: InnerJoin;
}

/**
 * Creates a `INNER JOIN` clause. Callable with or without `new`.
 *
 * @see {@link InnerJoinCtor} for the parameters.
 */
export const InnerJoin = function (
  this: InnerJoin,
  table: string | TableName | Select | Raw,
) {
  if (!(this instanceof InnerJoin)) return new InnerJoin(table);
  Join.call(this, JoinType.INNER, table);
} as InnerJoinCtor;

InnerJoin.prototype = InnerJoinClass.prototype;
InnerJoin.prototype.constructor = InnerJoin;

/**
 * A `INNER JOIN` clause, written as `inner join <table> [on <conditions>]`. The same
 * as {@link Join} with `JoinType.INNER`.
 *
 * Create one with {@link InnerJoin}, with or without `new`, add conditions with
 * {@link Join.on | on()}, and pass it to {@link Select.join}.
 *
 * @example
 * ```ts
 * Select().from('t1').join(InnerJoin('t2').on(Eq('t2.id', Field('t1.id'))));
 * // select * from t1 inner join t2 on t2.id = t1.id
 * ```
 */
export interface InnerJoin extends InnerJoinClass {}
