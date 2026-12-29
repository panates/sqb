/**
 * SQLite adapter for `@sqb/connect`, built on the runtime's own SQLite
 * module: `node:sqlite` on Node.js (22.5 or later) and `bun:sqlite` on Bun.
 *
 * Importing the package registers a {@link SqliteAdapter} with
 * `AdapterRegistry`. It also imports `@sqb/sqlite-dialect`, so the builder
 * can write SQLite SQL. After the import, a `SqbClient` with
 * `dialect: 'sqlite'` (or `driver: 'sqlite'`) connects through this adapter.
 *
 * @example
 * ```ts
 * import '@sqb/sqlite';
 * import { SqbClient } from '@sqb/connect';
 *
 * const client = new SqbClient({
 *   dialect: 'sqlite',
 *   database: './mydb.sqlite', // or ':memory:', or a named ':memory:my-db'
 * });
 * ```
 *
 * @packageDocumentation
 */

import '@sqb/sqlite-dialect';
import { AdapterRegistry } from '@sqb/connect';
import { SqliteAdapter } from './sqlite-adapter.js';

export * from './constants.js';
export * from './sqlite-adapter.js';
export * from './sqlite-connection.js';
export * from './sqlite-cursor.js';

AdapterRegistry.register(new SqliteAdapter());
