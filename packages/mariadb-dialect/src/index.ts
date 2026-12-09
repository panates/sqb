/**
 * MariaDB dialect for `@sqb/builder`.
 *
 * Importing the package registers its serializer (`MariadbSerializer`, not
 * exported) with `SerializerRegistry`. After that,
 * `query.generate({ dialect: 'mariadb' })` writes MariaDB SQL. `@sqb/mariadb`
 * imports this package itself, so you import it only when you use
 * `@sqb/builder` without the adapter.
 *
 * What the dialect changes:
 *
 * - Pagination is `LIMIT n OFFSET m`. An offset without a limit is written
 *   as `LIMIT 18446744073709551615 OFFSET m`, because MariaDB has no bare
 *   `OFFSET`.
 * - Parameters are named: `:name`. A parameter that holds an array and is
 *   compared with `Eq`, `In` and the like is expanded to one placeholder
 *   per element, `in (:ids_1, :ids_2)`, and each element is bound. An array
 *   written to a column is bound whole.
 * - A comparison with `null` becomes `is null` / `is not null`.
 * - Booleans are written as `1` and `0`.
 * - String literals double both the single quote and the backslash, since
 *   MariaDB reads a backslash as an escape character. A string in ISO form
 *   with a `T` (`'2026-12-04T14:05:22Z'`) is read as a `Date` and written
 *   as a date literal, so a `Z` or an offset in it is turned into the
 *   process's local wall time.
 * - A `Date` is written as its wall time in the process's time zone, with no
 *   offset: `'2026-12-04 14:05:22'`, with `.SSS` when it has milliseconds,
 *   and the date alone at midnight. A `Date` parameter goes to the driver
 *   unchanged.
 * - A Temporal value is written as text: `PlainDate` and `PlainDateTime`
 *   without an offset, `Instant` and `ZonedDateTime` with one. As a
 *   parameter it is bound as the same text.
 * - `ILike` / `NotILike` are written as `lower(left) like lower(right)` /
 *   `lower(left) not like lower(right)`, because MariaDB has no `ILIKE`. An
 *   `escape` option is kept.
 * - `RETURNING` is kept for `INSERT` and `DELETE`. For `UPDATE` it is not
 *   written, and `@sqb/mariadb` reads the row back with a second `SELECT`.
 *
 * @example
 * ```ts
 * import '@sqb/mariadb-dialect';
 * import { Param, Select } from '@sqb/builder';
 *
 * const q = Select().from('customer').where({ id: Param('ids') });
 * q.generate({ dialect: 'mariadb', params: { ids: [1, 2] } }).sql;
 * // select * from customer where id in (:ids_1,:ids_2)
 * ```
 *
 * @packageDocumentation
 */

import { SerializerRegistry } from '@sqb/builder';
import { MariadbSerializer } from './mariadb-serializer.js';

SerializerRegistry.register(new MariadbSerializer());

export * from './constants.js';
