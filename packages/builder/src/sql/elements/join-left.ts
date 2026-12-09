import { JoinType } from '../../enums.js';
import type { Select } from '../select.js';
import { Join } from './join.js';
import type { Raw } from './raw.js';
import { TableName } from './table-name.js';

// Implementation class behind the exported `LeftJoin`; the docs are on `export interface LeftJoin`.
class LeftJoinClass extends Join {}

/** Call and construct signatures of {@link LeftJoin}. */
export interface LeftJoinCtor {
  /**
   * Creates a `LEFT JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  new (table: string | TableName | Select | Raw): LeftJoin;
  /**
   * Creates a `LEFT JOIN` clause.
   *
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  (table: string | TableName | Select | Raw): LeftJoin;
  /** @internal */
  prototype: LeftJoin;
}

/**
 * Creates a `LEFT JOIN` clause. Callable with or without `new`.
 *
 * @see {@link LeftJoinCtor} for the parameters.
 */
export const LeftJoin = function (
  this: LeftJoin,
  table: string | TableName | Select | Raw,
) {
  if (!(this instanceof LeftJoin)) return new LeftJoin(table);
  Join.call(this, JoinType.LEFT, table);
} as LeftJoinCtor;

LeftJoin.prototype = LeftJoinClass.prototype;
LeftJoin.prototype.constructor = LeftJoin;

/**
 * A `LEFT JOIN` clause, written as `left join <table> [on <conditions>]`. The same
 * as {@link Join} with `JoinType.LEFT`.
 *
 * Create one with {@link LeftJoin}, with or without `new`, add conditions with
 * {@link Join.on | on()}, and pass it to {@link Select.join}.
 *
 * @example
 * ```ts
 * Select()
 *   .from('customers c')
 *   .join(LeftJoin('addresses a').on(Eq('a.customer_id', Field('c.id'))));
 * // select * from customers c left join addresses a on a.customer_id = c.id
 * ```
 */
export interface LeftJoin extends LeftJoinClass {}
