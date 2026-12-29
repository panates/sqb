/**
 * PostgreSQL dialect for `@sqb/builder`.
 *
 * Importing the package registers its serializer (`PostgresSerializer`, not
 * exported) with `SerializerRegistry`. After that,
 * `query.generate({ dialect: 'postgres' })` writes PostgreSQL SQL.
 * `@sqb/postgres` imports this package itself, so you import it only when
 * you use `@sqb/builder` without the adapter.
 *
 * What the dialect changes:
 *
 * - Pagination is `LIMIT n` and `OFFSET n`, each written only when set.
 * - Parameters are positional: `$1, $2, ...`.
 * - A comparison with `null` (or a parameter that is `null`) becomes
 *   `is null` / `is not null`, and the unused parameter is dropped.
 * - `In` / `NotIn` against an array column becomes `= ANY(...)` /
 *   `!= ALL(...)`, or the `&&` overlap operator when both sides are arrays.
 * - `Match` becomes full-text search: `col @@ plainto_tsquery('simple', ...)`.
 *   The third argument of `Match` names another text search configuration;
 *   it must be a string, and an object throws a `TypeError`.
 * - A `Date` literal is written with the process's UTC offset, for example
 *   `'2026-12-04 14:05:22+03:00'`, so a `timestamptz` column stores the
 *   right moment. A `timestamp`, `date` or `time` column ignores the offset.
 *   A `Date` parameter is passed to the driver unchanged.
 * - A `Buffer` or `Uint8Array` literal is written as
 *   `decode('6162', 'hex')`, a `bytea`.
 * - A Temporal value keeps the base builder text: `PlainDate` and
 *   `PlainDateTime` without an offset, `Instant` and `ZonedDateTime` with
 *   one.
 *
 * @example
 * ```ts
 * import '@sqb/postgres-dialect';
 * import { Select } from '@sqb/builder';
 *
 * const q = Select().from('customer').limit(10).offset(20);
 * q.generate({ dialect: 'postgres' }).sql;
 * // select * from customer LIMIT 10 OFFSET 20
 * ```
 *
 * @packageDocumentation
 */

import { SerializerRegistry } from '@sqb/builder';
import { PostgresSerializer } from './postgres-serializer.js';

SerializerRegistry.register(new PostgresSerializer());

export * from './constants.js';
