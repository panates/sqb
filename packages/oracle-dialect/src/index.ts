/**
 * Oracle Database dialect for `@sqb/builder`.
 *
 * Importing the package registers its serializer (`OracleSerializer`, not
 * exported) with `SerializerRegistry`. After that,
 * `query.generate({ dialect: 'oracle' })` writes Oracle SQL. `@sqb/oracle`
 * imports this package itself, so you import it only when you use
 * `@sqb/builder` without the adapter.
 *
 * What the dialect changes:
 *
 * - Pagination depends on `dialectVersion`. From version 12 it is
 *   `OFFSET n ROWS FETCH NEXT m ROWS ONLY`, or `FETCH FIRST m ROWS ONLY`
 *   without an offset. Below 12, or when the version is not given, the query
 *   is wrapped in a `ROWNUM` subquery that adds a `row$number` column;
 *   `@sqb/oracle` removes that column from the result.
 * - A `SELECT` without a table reads `from dual`.
 * - A `Buffer` or `Uint8Array` literal is written as `hextoraw('6162')`.
 *   No bytes give `hextoraw('')`, which Oracle stores as `NULL`.
 * - Parameters are named: `:name`. A parameter that holds an array is
 *   written into the SQL as a literal list, in every kind of statement,
 *   because Oracle cannot bind an array. `Eq` / `Ne` against an array
 *   become `in` / `not in`.
 * - A comparison with `null` becomes `is null` / `is not null`.
 * - Booleans are written as `1` and `0`.
 * - A `Date` literal is its wall time in the process's time zone, wrapped
 *   in the constructor its shape needs:
 *   `to_date('2026-12-04', 'yyyy-mm-dd')` at midnight,
 *   `to_date(..., 'yyyy-mm-dd hh24:mi:ss')` with a time, and
 *   `to_timestamp(..., 'yyyy-mm-dd hh24:mi:ss.ff3')` with milliseconds.
 * - A `Date` parameter in a `SELECT` or `DELETE` is bound as the same text,
 *   and its placeholder is wrapped the same way, for example
 *   `to_timestamp(:p, 'yyyy-mm-dd hh24:mi:ss.ff3')`. In an `INSERT` or
 *   `UPDATE` it goes to the driver unchanged.
 * - A Temporal value, as a literal or as a parameter in any statement, is
 *   written or bound as text in the same way: `PlainDate` and
 *   `PlainDateTime` with `to_date` / `to_timestamp`, `Instant` and
 *   `ZonedDateTime` with `to_timestamp_tz(..., '... tzh:tzm')`.
 * - A string literal `'yyyy-mm-dd'` is written with `to_date`, and an ISO
 *   string with a `T` with `to_timestamp`, or `to_timestamp_tz` when it has
 *   an offset.
 * - `ILike` / `NotILike` are written as `lower(left) like lower(right)` /
 *   `lower(left) not like lower(right)`, because Oracle has no `ILIKE`. An
 *   `escape` option is kept.
 * - `RETURNING` is not written. `@sqb/oracle` reads the row back with a
 *   second `SELECT`.
 * - String aggregation is written as `listagg(...) within group (...)`, and
 *   a sequence value as `name.nextval` / `name.currval`. Optimizer hints of
 *   the tables are written as `/*+ ... *\/`.
 *
 * @example
 * ```ts
 * import '@sqb/oracle-dialect';
 * import { Select } from '@sqb/builder';
 *
 * const q = Select().from('customer').limit(5);
 * q.generate({ dialect: 'oracle', dialectVersion: '19' }).sql;
 * // select * from customer FETCH FIRST 5 ROWS ONLY
 * ```
 *
 * @packageDocumentation
 */

import { SerializerRegistry } from '@sqb/builder';
import { OracleSerializer } from './oracle-serializer.js';

SerializerRegistry.register(new OracleSerializer());

export * from './constants.js';
