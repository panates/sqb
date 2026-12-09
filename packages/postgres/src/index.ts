/**
 * PostgreSQL adapter for `@sqb/connect`, built on the `postgrejs` driver.
 *
 * Importing the package registers a {@link PgAdapter} with `AdapterRegistry`.
 * It also imports `@sqb/postgres-dialect`, so the builder can write
 * PostgreSQL SQL. After the import, a `SqbClient` with `dialect: 'postgres'`
 * (or `driver: 'postgrejs'`) connects through this adapter.
 *
 * @example
 * ```ts
 * import '@sqb/postgres';
 * import { SqbClient } from '@sqb/connect';
 *
 * const client = new SqbClient({
 *   dialect: 'postgres',
 *   host: 'localhost',
 *   database: 'mydb',
 *   user: 'myuser',
 *   password: 'mypassword',
 * });
 * ```
 *
 * @packageDocumentation
 */

import '@sqb/postgres-dialect';
import { AdapterRegistry } from '@sqb/connect';
import { PgAdapter } from './pg-adapter.js';

AdapterRegistry.register(new PgAdapter());

export * from './constants.js';
export * from './pg-adapter.js';
export * from './pg-connection.js';
export * from './pg-cursor.js';
