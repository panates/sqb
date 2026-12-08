import '@sqb/mssql-dialect';
import type { Adapter, ClientConfiguration } from '@sqb/connect';
import sql from 'mssql';
import { MssqlConnection } from './mssql-connection.js';

/**
 * The `@sqb/connect` {@link Adapter} for Microsoft SQL Server, built on the
 * `mssql` driver (`tedious`). Importing `@sqb/mssql` registers one instance
 * with `AdapterRegistry`, so you do not create it yourself.
 */
export class MssqlAdapter implements Adapter {
  /** The driver name, `'mssql'`. Matches `ClientConfiguration.driver`. */
  driver = 'mssql';
  /** The dialect name, `'mssql'`. Matches `ClientConfiguration.dialect`. */
  dialect = 'mssql';
  /** Cursor-mode queries are supported. */
  features: Adapter.Features = {
    cursor: true,
  };

  /**
   * Opens an `mssql` `ConnectionPool` and waits for it to connect. Each SQB
   * connection has a pool of its own.
   *
   * The driver config is built like this:
   *
   * - `server` is `config.host`, or `'localhost'` when it is not set.
   * - `options.encrypt` is `driverOptions.encrypt`, default `false`.
   * - `options.trustServerCertificate` is
   *   `driverOptions.trustServerCertificate`, default `true`.
   * - `options.useUTC` is `driverOptions.useUTC`, default `false`, so a
   *   column without a time zone is read and written as a local wall time,
   *   as the other adapters do.
   * - The keys of `driverOptions.options` are merged over these options.
   * - All other `driverOptions` keys are copied to the top level of the
   *   config, so `driverOptions.server` replaces the host.
   * - `port`, `user`, `password` and `database` from `config` are set last,
   *   when they are given. `config.schema` is not used.
   *
   * @param config - The client configuration.
   * @returns The connected pool, wrapped in a {@link MssqlConnection}.
   * @throws Error Whatever the driver throws when it cannot connect.
   */
  async connect(config: ClientConfiguration): Promise<Adapter.Connection> {
    const { options: driverConnOptions, ...driverOptions } =
      (config.driverOptions || {}) as Record<string, any>;
    const cfg: sql.config = {
      server: config.host || 'localhost',
      ...driverOptions,
      options: {
        encrypt: driverOptions.encrypt ?? false,
        trustServerCertificate: driverOptions.trustServerCertificate ?? true,
        /* `tedious` defaults to reading a zone-less column as if its wall time
           were UTC, which leaves the Date's local reading shifted by the
           process's offset. Every other driver here reads such a column as a
           local wall time, and that is what `@sqb/builder` writes back, so
           this brings SQL Server in line. */
        useUTC: driverOptions.useUTC ?? false,
        ...driverConnOptions,
      },
    };
    if (config.port) cfg.port = config.port;
    if (config.user) cfg.user = config.user;
    if (config.password) cfg.password = config.password;
    if (config.database) cfg.database = config.database;

    const pool = new sql.ConnectionPool(cfg);
    await pool.connect();
    return new MssqlConnection(pool);
  }
}
