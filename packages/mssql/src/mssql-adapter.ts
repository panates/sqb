import '@sqb/mssql-dialect';
import type { Adapter, ClientConfiguration } from '@sqb/connect';
import sql from 'mssql';
import { MssqlConnection } from './mssql-connection.js';

/**
 * `@sqb/connect` {@link Adapter} for Microsoft SQL Server, wrapping the
 * `mssql` npm package's `tedious` driver. Registered automatically as a
 * side effect of importing this package - see `index.ts`.
 */
export class MssqlAdapter implements Adapter {
  driver = 'mssql';
  dialect = 'mssql';
  features: Adapter.Features = {
    cursor: true,
  };

  /**
   * Opens a new `mssql` connection pool and waits for it to connect.
   * Defaults `encrypt` to `false` and `trustServerCertificate` to `true`
   * (suited to a local/on-prem SQL Server without a trusted TLS
   * certificate), and `useUTC` to `false` so a zone-less column round-trips
   * as a wall time like every other adapter here - all overridable via
   * `config.driverOptions`.
   */
  async connect(config: ClientConfiguration): Promise<Adapter.Connection> {
    const driverOptions: Record<string, any> = { ...config.driverOptions };
    const cfg: sql.config = {
      server: config.host || 'localhost',
      options: {
        encrypt: driverOptions.encrypt ?? false,
        trustServerCertificate: driverOptions.trustServerCertificate ?? true,
        /* `tedious` defaults to reading a zone-less column as if its wall time
           were UTC, which leaves the Date's local reading shifted by the
           process's offset. Every other driver here reads such a column as a
           local wall time, and that is what `@sqb/builder` writes back, so
           this brings SQL Server in line. */
        useUTC: driverOptions.useUTC ?? false,
        ...driverOptions.options,
      },
      ...driverOptions,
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
