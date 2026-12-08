import '@sqb/mariadb-dialect';
import type { Adapter, ClientConfiguration } from '@sqb/connect';
import { type ConnectionConfig, createConnection } from 'mariadb';
import { MariadbConnection } from './mariadb-connection.js';

/**
 * The `@sqb/connect` {@link Adapter} for MariaDB, built on the `mariadb`
 * driver. Importing `@sqb/mariadb` registers one instance with
 * `AdapterRegistry`, so you do not create it yourself.
 */
export class MariadbAdapter implements Adapter {
  /** The driver name, `'mariadb'`. Matches `ClientConfiguration.driver`. */
  driver = 'mariadb';
  /** The dialect name, `'mariadb'`. Matches `ClientConfiguration.dialect`. */
  dialect = 'mariadb';
  /** Cursor-mode queries are supported. Parameters are sent by name (`:name`). */
  // `positionalParams` is set, but nothing in @sqb/connect reads it.
  features: Adapter.Features = {
    cursor: true,
    positionalParams: true,
  };

  /**
   * Opens one `mariadb` connection and sets the session time zone.
   *
   * `config.driverOptions` is copied into the driver's connection options
   * first. Then `host`, `port`, `user`, `password` and `database` from
   * `config` are set on it, when they are given, and win over the same keys
   * in `driverOptions`. `config.schema` is not used.
   * `namedPlaceholders`, `decimalAsNumber`, `bigIntAsNumber` and
   * `insertIdAsNumber` are always set to `true`, so named parameters work and
   * `DECIMAL`, `BIGINT` and insert ID values come back as numbers.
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
   * @returns The opened connection, wrapped in a {@link MariadbConnection}.
   * @throws Error Whatever the driver throws when it cannot connect or
   *   cannot set the time zone. In the second case the driver connection is
   *   closed before the error is thrown.
   */
  async connect(config: ClientConfiguration): Promise<Adapter.Connection> {
    const { sessionTimeZone, ...driverOptions } = (config.driverOptions ||
      {}) as Record<string, any>;
    const cfg: ConnectionConfig = { ...driverOptions };
    if (config.host) cfg.host = config.host;
    if (config.port) cfg.port = config.port;
    if (config.user) cfg.user = config.user;
    if (config.password) cfg.password = config.password;
    if (config.database) cfg.database = config.database;
    cfg.namedPlaceholders = true;
    // Keep numeric/id columns as JS numbers instead of strings/BigInt, to
    // match the convention @sqb/mysql already established for parity across
    // adapters.
    cfg.decimalAsNumber = true;
    cfg.bigIntAsNumber = true;
    cfg.insertIdAsNumber = true;

    const connection = await createConnection(cfg);
    const out = new MariadbConnection(connection, sessionTimeZone);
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
