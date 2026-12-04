import '@sqb/mysql-dialect';
import type { Adapter, ClientConfiguration } from '@sqb/connect';
import mysql from 'mysql2/promise';
import { MysqlConnection } from './mysql-connection.js';

/**
 * `@sqb/connect` {@link Adapter} for MySQL, wrapping the `mysql2` npm
 * package. Registered automatically as a side effect of importing this
 * package - see `index.ts`.
 */
export class MysqlAdapter implements Adapter {
  driver = 'mysql2';
  dialect = 'mysql';
  features: Adapter.Features = {
    cursor: true,
    positionalParams: true,
  };

  /**
   * Opens a new `mysql2` driver connection, configured for named
   * placeholders and JS-`number` decimal results (rather than the
   * driver's default of strings).
   *
   * The session's `time_zone` is set to the process's own UTC offset, unless
   * `driverOptions.sessionTimeZone` says otherwise - see
   * {@link MysqlConnection.applySessionTimeZone} for what that fixes. Pass
   * `false` to leave the server's session alone, or a string (`'+00:00'`,
   * `'SYSTEM'`, or a named zone if the server has its time-zone tables
   * loaded) to pin it.
   */
  async connect(config: ClientConfiguration): Promise<Adapter.Connection> {
    const { sessionTimeZone, ...driverOptions } = (config.driverOptions ||
      {}) as Record<string, any>;
    const cfg: mysql.ConnectionOptions = { ...driverOptions };
    if (config.host) cfg.host = config.host;
    if (config.port) cfg.port = config.port;
    if (config.user) cfg.user = config.user;
    if (config.password) cfg.password = config.password;
    if (config.database) cfg.database = config.database;
    cfg.namedPlaceholders = true;
    cfg.decimalNumbers = true;

    const connection = await mysql.createConnection(cfg);
    const out = new MysqlConnection(connection, sessionTimeZone);
    await out.applySessionTimeZone();
    return out;
  }
}
