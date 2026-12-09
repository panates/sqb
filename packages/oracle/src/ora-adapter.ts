import '@sqb/oracle-dialect';
import * as fs from 'node:fs';
import * as os from 'node:os';
import path from 'node:path';
import type { Adapter, ClientConfiguration } from '@sqb/connect';
import oracledb from 'oracledb';
import { clientConfigurationToDriver } from './helpers.js';
import { OraConnection } from './ora-connection.js';

/** The `@sqb/connect` {@link ClientConfiguration} that {@link OraAdapter.connect} accepts. */
export interface OraClientConfiguration extends ClientConfiguration {
  /**
   * Options for `oracledb.getConnection()`. Every key is passed to the
   * driver, and a key here wins over `user` and `password` from the
   * configuration.
   */
  driverOptions?: {
    /**
     * Has no effect. The Oracle Client libraries are looked up once, when
     * `@sqb/oracle` is imported, whatever this is set to.
     *
     * @deprecated Has no effect.
     */
    direct?: boolean;
  };
}

/**
 * The `@sqb/connect` {@link Adapter} for Oracle Database, built on the
 * `oracledb` driver. Importing `@sqb/oracle` registers one instance with
 * `AdapterRegistry`, so you do not create it yourself.
 */
export class OraAdapter implements Adapter {
  /** The driver name, `'oracledb'`. Matches `ClientConfiguration.driver`. */
  driver = 'oracledb';
  /** The dialect name, `'oracle'`. Matches `ClientConfiguration.dialect`. */
  dialect = 'oracle';
  /** Cursors and schemas are supported. */
  features: Adapter.Features = {
    cursor: true,
    schema: true,
    // fetchAsString: [DataType.DATE, DataType.TIMESTAMP, DataType.TIMESTAMPTZ]
  };

  /**
   * Opens one `oracledb` connection.
   *
   * The driver's connection attributes are built like this:
   *
   * - `user` and `password` come from `config`, then every key of
   *   `config.driverOptions` is copied over them.
   * - When `config.host` is set, `connectString` is built as
   *   `host:port/database`. `host` may be a URL such as
   *   `user:password@dbhost:1521/ORCLPDB1`. `config.port` and
   *   `config.database` win over the URL's port and path, and the port
   *   defaults to `1521`. A user name or password in the URL is used only
   *   when none is set otherwise and `driverOptions.externalAuth` is not set.
   * - Without `config.host`, `port` and `database` are not used; give
   *   `driverOptions.connectString` instead.
   *
   * After connecting, it reads the session ID ({@link OraConnection.sessionId})
   * and, when `config.schema` is set, switches to that schema.
   *
   * @param config - The client configuration.
   * @returns The opened connection, wrapped in an {@link OraConnection}.
   * @throws Error Whatever the driver throws when it cannot connect, read the
   *   session ID or set the schema. An opened connection is closed before the
   *   error is rethrown.
   */
  async connect(config: OraClientConfiguration): Promise<Adapter.Connection> {
    const cfg = clientConfigurationToDriver(config);
    // Get oracle connection
    const connection = await oracledb.getConnection(cfg);
    try {
      /* Retrieve sessionId */
      let sessionId;
      const r = await connection.execute<any>(
        'select sid from v$mystat where rownum <= 1',
        [],
        {},
      );
      if (r && r.rows) sessionId = r.rows[0][0];

      const oracon = new OraConnection(connection, sessionId);
      /* Set default schema */
      if (config.schema) await oracon.setSchema(config.schema);
      return oracon;
    } catch (e) {
      if (connection) await connection.close();
      throw e;
    }
  }
}

let oracleClientInitialized = false;

/**
 * Locates Oracle's native client libraries (`libclntsh.so`/`.dylib`/
 * `oci.dll`, depending on platform) under any directory listed in
 * `LD_LIBRARY_PATH` or `ORA_HOME`, and initializes `oracledb`'s Thick mode
 * with the first one found. A no-op after the first successful call, and
 * a no-op entirely if no matching library is found (leaving the driver in
 * its default Thin mode).
 */
function initOracleClient() {
  if (oracleClientInitialized) return;
  const libDirs = [
    ...(process.env.LD_LIBRARY_PATH?.split(path.delimiter) || []),
    ...(process.env.ORA_HOME?.split(path.delimiter) || []),
  ];
  for (const libDir of libDirs) {
    if (
      (os.type() === 'Linux' &&
        fs.existsSync(path.join(libDir, 'libclntsh.so'))) ||
      (os.type() === 'Darwin' &&
        fs.existsSync(path.join(libDir, 'libclntsh.dylib'))) ||
      (os.type() === 'Windows_NT' &&
        fs.existsSync(path.join(libDir, 'oci.dll')))
    ) {
      oracledb.initOracleClient({ libDir });
      oracleClientInitialized = true;
      return;
    }
  }
}

initOracleClient();
