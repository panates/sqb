import '@sqb/postgres-dialect';
import { type Adapter, type ClientConfiguration, DataType } from '@sqb/connect';
import { Connection, type ConnectionConfiguration } from 'postgrejs';
import { PgConnection } from './pg-connection.js';

/**
 * The `@sqb/connect` {@link Adapter} for PostgreSQL, built on the `postgrejs`
 * driver. Importing `@sqb/postgres` registers one instance with
 * `AdapterRegistry`, so you do not create it yourself.
 */
export class PgAdapter implements Adapter {
  /** The driver name, `'postgrejs'`. Matches `ClientConfiguration.driver`. */
  driver = 'postgrejs';
  /** The dialect name, `'postgres'`. Matches `ClientConfiguration.dialect`. */
  dialect = 'postgres';
  /**
   * Cursors and schemas are supported, parameters are positional (`$1`), and
   * `DATE`, `TIMESTAMP` and `TIMESTAMPTZ` can be fetched as strings.
   */
  features: Adapter.Features = {
    cursor: true,
    schema: true,
    fetchAsString: [DataType.DATE, DataType.TIMESTAMP, DataType.TIMESTAMPTZ],
    positionalParams: true,
  };

  /**
   * Opens one `postgrejs` connection.
   *
   * `config.driverOptions` is copied into the driver's
   * `ConnectionConfiguration` first. Then `host`, `port`, `user`,
   * `password`, `database` and `schema` from `config` are set on it, when
   * they are given, and win over the same keys in `driverOptions`.
   *
   * @param config - The client configuration.
   * @returns The opened connection, wrapped in a {@link PgConnection}.
   * @throws Error Whatever the driver throws when it cannot connect. The
   *   connection is closed before the error is rethrown.
   */
  async connect(config: ClientConfiguration): Promise<Adapter.Connection> {
    const cfg: ConnectionConfiguration = { ...config.driverOptions };
    if (config.user) cfg.user = config.user;
    if (config.password) cfg.password = config.password;
    if (config.host) cfg.host = config.host;
    if (config.port) cfg.port = config.port;
    if (config.database) cfg.database = config.database;
    if (config.schema) cfg.schema = config.schema;

    const connection = new Connection(cfg);
    try {
      await connection.connect();
      return new PgConnection(connection);
    } catch (e) {
      await connection.close(0);
      throw e;
    }
  }
}
