/**
 * Oracle Database adapter for `@sqb/connect`, built on the `oracledb`
 * driver.
 *
 * Importing the package registers an {@link OraAdapter} with
 * `AdapterRegistry`. It also imports `@sqb/oracle-dialect`, so the builder
 * can write Oracle SQL. After the import, a `SqbClient` with
 * `dialect: 'oracle'` (or `driver: 'oracledb'`) connects through this
 * adapter.
 *
 * @example
 * ```ts
 * import '@sqb/oracle';
 * import { SqbClient } from '@sqb/connect';
 *
 * const client = new SqbClient({
 *   dialect: 'oracle',
 *   host: 'localhost',
 *   database: 'ORCLPDB1',
 *   user: 'myuser',
 *   password: 'mypassword',
 * });
 * ```
 *
 * @packageDocumentation
 */

import '@sqb/oracle-dialect';
import { AdapterRegistry } from '@sqb/connect';
import { OraAdapter } from './ora-adapter.js';

export * from './constants.js';
export * from './ora-adapter.js';
export * from './ora-connection.js';
export * from './ora-cursor.js';

AdapterRegistry.register(new OraAdapter());
