/**
 * Microsoft SQL Server adapter for `@sqb/connect`, built on the `mssql`
 * driver (`tedious`).
 *
 * Importing the package registers an {@link MssqlAdapter} with
 * `AdapterRegistry`. It also imports `@sqb/mssql-dialect`, so the builder
 * can write T-SQL. After the import, a `SqbClient` with `dialect: 'mssql'`
 * (or `driver: 'mssql'`) connects through this adapter.
 *
 * @example
 * ```ts
 * import '@sqb/mssql';
 * import { SqbClient } from '@sqb/connect';
 *
 * const client = new SqbClient({
 *   dialect: 'mssql',
 *   host: 'localhost',
 *   database: 'mydb',
 *   user: 'myuser',
 *   password: 'mypassword',
 * });
 * ```
 *
 * @packageDocumentation
 */

import '@sqb/mssql-dialect';
import { AdapterRegistry } from '@sqb/connect';
import { MssqlAdapter } from './mssql-adapter.js';

export * from './constants.js';
export * from './mssql-adapter.js';
export * from './mssql-connection.js';
export * from './mssql-cursor.js';

AdapterRegistry.register(new MssqlAdapter());
