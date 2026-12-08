import '@sqb/mysql-dialect';
import type { Adapter, ClientConfiguration } from '@sqb/connect';
import mysql from 'mysql2/promise';
import { MysqlConnection } from './mysql-connection.js';

/**
 * The `@sqb/connect` {@link Adapter} for MySQL, built on the `mysql2`
 * driver. Importing `@sqb/mysql` registers one instance with
 * `AdapterRegistry`, so you do not create it yourself.
 */
export class MysqlAdapter implements Adapter {
  /** The driver name, `'mysql2'`. Matches `ClientConfiguration.driver`. */
  driver = 'mysql2';
  /** The dialect name, `'mysql'`. Matches `ClientConfiguration.dialect`. */
  dialect = 'mysql';
  /** Cursor-mode queries are supported. Parameters are sent by name (`:name`). */
  // `positionalParams` is set, but nothing in @sqb/connect reads it.
  features: Adapter.Features = {
    cursor: true,
    positionalParams: true,
  };

  /**
   * Opens one `mysql2` connection and sets the session time zone.
   *
   * `config.driverOptions` is copied into the driver's connection options
   * first. Then `host`, `port`, `user`, `password` and `database` from
   * `config` are set on it, when they are given, and win over the same keys
   * in `driverOptions`. `config.schema` is not used.
   * `namedPlaceholders` and `decimalNumbers` are always set to `true`, so
   * named parameters work and `DECIMAL` values come back as numbers.
   *
   * `driverOptions.sessionTimeZone` is read by this adapter and not passed
   * to the driver. It sets the session's `time_zone`:
   *
   * - Not set: the process's time zone name from `Intl` (for example
   *   `Europe/Berlin`). If the server rejects the name because its time-zone
   *   tables are not loaded, the current UTC offset of the process (for
   *   example `+02:00`) is used instead.
   * - A string, such as `'+00:00'`, `'SYSTEM'` or a zone name: sent as
   *   given. If the server rejects it, `connect` throws.
   * - `false`: the session's time zone is not changed.
   *
   * This keeps `TIMESTAMP` columns storing the moment a `Date` names.
   * `DATETIME`, `DATE` and `TIME` columns are not affected.
   *
   * @param config - The client configuration.
   * @returns The opened connection, wrapped in a {@link MysqlConnection}.
   * @throws Error Whatever the driver throws when it cannot connect or
   *   cannot set the time zone. In the second case the driver connection is
   *   closed before the error is thrown.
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
    try {
      await out.applySessionTimeZone();
    } catch (e) {
      // Do not leave the driver connection open when connect fails.
      await out.close().catch(() => undefined);
      throw e;
    }
    return out;
  }
}
