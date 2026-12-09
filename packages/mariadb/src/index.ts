/**
 * MariaDB adapter for `@sqb/connect`, built on the `mariadb` driver.
 *
 * Importing the package registers a {@link MariadbAdapter} with
 * `AdapterRegistry`. It also imports `@sqb/mariadb-dialect`, so the builder can
 * write MariaDB SQL. After the import, a `SqbClient` with `dialect: 'mariadb'`
 * (or `driver: 'mariadb'`) connects through this adapter.
 *
 * Each connection sets the session's `time_zone` to the process's time
 * zone. Set `driverOptions.sessionTimeZone` to choose another zone, or to
 * `false` to leave it alone; see {@link MariadbAdapter.connect}.
 *
 * @example
 * ```ts
 * import '@sqb/mariadb';
 * import { SqbClient } from '@sqb/connect';
 *
 * const client = new SqbClient({
 *   dialect: 'mariadb',
 *   host: 'localhost',
 *   database: 'mydb',
 *   user: 'myuser',
 *   password: 'mypassword',
 * });
 * ```
 *
 * @packageDocumentation
 */

import '@sqb/mariadb-dialect';
import { AdapterRegistry } from '@sqb/connect';
import { MariadbAdapter } from './mariadb-adapter.js';

export * from './constants.js';
export * from './mariadb-adapter.js';
export * from './mariadb-connection.js';
export * from './mariadb-cursor.js';

AdapterRegistry.register(new MariadbAdapter());
