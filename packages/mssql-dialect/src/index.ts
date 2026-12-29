/**
 * Microsoft SQL Server (T-SQL) dialect for `@sqb/builder`.
 *
 * Importing the package registers its serializer (`MSSqlSerializer`, not
 * exported) with `SerializerRegistry`. After that,
 * `query.generate({ dialect: 'mssql' })` writes T-SQL. `@sqb/mssql` imports
 * this package itself, so you import it only when you use `@sqb/builder`
 * without the adapter.
 *
 * What the dialect changes:
 *
 * - Pagination is `OFFSET n ROWS FETCH NEXT m ROWS ONLY`. T-SQL needs an
 *   `ORDER BY` for it, so `ORDER BY (SELECT NULL)` is added when the query
 *   has none.
 * - Parameters are named: `@name`. A parameter that holds an array and is
 *   compared with `Eq`, `In` and the like is written into the SQL as a
 *   literal list, `in (1,2)`, and is not bound.
 * - A comparison with `null` becomes `is null` / `is not null`.
 * - Booleans are written as `1` and `0`.
 * - A `Buffer` or `Uint8Array` literal is written as a binary constant,
 *   `0x6162`.
 * - A string in ISO form with a `T` (`'2026-12-04T14:05:22Z'`) is read as a
 *   `Date` and written as a date literal, so a `Z` or an offset in it is
 *   turned into the process's local wall time.
 * - A `Date` is written as its wall time in the process's time zone, with no
 *   offset: `'2026-12-04 14:05:22'`, with `.SSS` when it has milliseconds,
 *   and the date alone at midnight. A `Date` parameter goes to the driver
 *   unchanged.
 * - A Temporal value is written as text: `PlainDate` and `PlainDateTime`
 *   without an offset, `Instant` and `ZonedDateTime` with one. As a
 *   parameter it is bound as the same text.
 * - `ILike` / `NotILike` are written as `lower(left) like lower(right)` /
 *   `lower(left) not like lower(right)`, because SQL Server has no `ILIKE`. An
 *   `escape` option is kept.
 * - `RETURNING` is not written. `@sqb/mssql` adds an `OUTPUT` clause
 *   instead.
 *
 * @example
 * ```ts
 * import '@sqb/mssql-dialect';
 * import { Select } from '@sqb/builder';
 *
 * const q = Select().from('customer').limit(10).offset(20);
 * q.generate({ dialect: 'mssql' }).sql;
 * // select * from customer ORDER BY (SELECT NULL) OFFSET 20 ROWS FETCH NEXT 10 ROWS ONLY
 * ```
 *
 * @packageDocumentation
 */

import { SerializerRegistry } from '@sqb/builder';
import { MSSqlSerializer } from './ms-sql-serializer.js';

SerializerRegistry.register(new MSSqlSerializer());

export * from './constants.js';
