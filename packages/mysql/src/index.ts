/**
 * MySQL adapter for `@sqb/connect`, built on the `mysql2` driver.
 *
 * Importing the package registers a {@link MysqlAdapter} with
 * `AdapterRegistry`. It also imports `@sqb/mysql-dialect`, so the builder can
 * write MySQL SQL. After the import, a `SqbClient` with `dialect: 'mysql'`
 * (or `driver: 'mysql2'`) connects through this adapter.
 *
 * Each connection sets the session's `time_zone` to the process's time
 * zone. Set `driverOptions.sessionTimeZone` to choose another zone, or to
 * `false` to leave it alone; see {@link MysqlAdapter.connect}.
 *
 * @example
 * ```ts
 * import '@sqb/mysql';
 * import { SqbClient } from '@sqb/connect';
 *
 * const client = new SqbClient({
 *   dialect: 'mysql',
 *   host: 'localhost',
 *   database: 'mydb',
 *   user: 'myuser',
 *   password: 'mypassword',
 * });
 * ```
 *
 * @packageDocumentation
 */

import '@sqb/mysql-dialect';
import { AdapterRegistry } from '@sqb/connect';
import { MysqlAdapter } from './mysql-adapter.js';

export * from './constants.js';
export * from './mysql-adapter.js';
export * from './mysql-connection.js';
export * from './mysql-cursor.js';

AdapterRegistry.register(new MysqlAdapter());
