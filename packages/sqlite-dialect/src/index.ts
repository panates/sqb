/**
 * SQLite dialect for `@sqb/builder`.
 *
 * Importing the package registers its serializer (`SqliteSerializer`, not
 * exported) with `SerializerRegistry`. After that,
 * `query.generate({ dialect: 'sqlite' })` writes SQLite SQL. `@sqb/sqlite`
 * imports this package itself, so you import it only when you use
 * `@sqb/builder` without the adapter.
 *
 * What the dialect changes:
 *
 * - Pagination is `LIMIT n` and `OFFSET n`, each written only when set.
 * - `ILike` / `NotILike` are written as `lower(left) like lower(right)` /
 *   `lower(left) not like lower(right)`, because SQLite has no `ILIKE`. An
 *   `escape` option is kept.
 *   `lower()` folds only ASCII letters, as SQLite's `LIKE` does.
 * - `RETURNING` is not written. `@sqb/sqlite` reads the row back with a
 *   second `SELECT`.
 * - `Match` becomes an FTS5 full-text search. The right side is an FTS5
 *   query; use {@link toFtsQuery} to search for the words a person typed.
 *   The third argument of `Match` picks the form:
 *   - `Match('message', value)` gives `message MATCH :p`, for a query on
 *     the FTS5 table itself.
 *   - `Match('message', value, 'logs_fts')` gives
 *     `rowid IN (SELECT rowid FROM logs_fts WHERE message MATCH :p)`, for a
 *     table indexed by an external-content FTS5 table that shares its
 *     rowids.
 *   - `Match('l.message', value, { table: 'logs_fts', key: 'l.id' })` gives
 *     `l.id IN (SELECT rowid FROM logs_fts WHERE message MATCH :p)`, for an
 *     aliased table or an `INTEGER PRIMARY KEY` named by column. Only the
 *     last part of the left side is used inside the subquery.
 *
 * Everything else, such as `:name` parameters and `Date` literals, is
 * written by the base builder.
 *
 * @example
 * ```ts
 * import { toFtsQuery } from '@sqb/sqlite-dialect';
 * import { Match, Param, Select } from '@sqb/builder';
 *
 * const q = Select('id')
 *   .from('logs')
 *   .where(Match('message', Param('text'), 'logs_fts'));
 * q.generate({
 *   dialect: 'sqlite',
 *   params: { text: toFtsQuery('ORU^R01 refused') },
 * }).sql;
 * // select id from logs where rowid IN (SELECT rowid FROM logs_fts WHERE message MATCH :text)
 * ```
 *
 * @packageDocumentation
 */

import { SerializerRegistry } from '@sqb/builder';
import { SqliteSerializer } from './sqlite-serializer.js';

SerializerRegistry.register(new SqliteSerializer());

export * from './constants.js';
export * from './fts.js';
