import { initAdapterTests } from '@sqb/adapter-tests';
import { expect } from 'expect';
import { MssqlAdapter } from '../src/mssql-adapter.js';
import { createTestSchema } from './_support/create-db.js';

describe('mssql:MssqlAdapter', () => {
  const adapter = new MssqlAdapter();
  const database = process.env.MSSQL_DATABASE || 'sqb_test';

  if (process.env.SKIP_CREATE_DB !== 'true') {
    before(async () => {
      await createTestSchema(database);
    }).timeout(60000);
  }

  const env = process.env;
  const config = {
    host: env.MSSQL_HOST,
    port: env.MSSQL_PORT ? parseInt(env.MSSQL_PORT, 10) : undefined,
    database,
    user: env.MSSQL_USER || 'sa',
    password: env.MSSQL_PASSWORD || 'Sqb_Test_2024!',
  };

  it('should merge driverOptions.options over the default driver options', async () => {
    /* Without the merge, the given options replace encrypt: false and
       trustServerCertificate: true, and the driver's own defaults then try
       TLS against the test server's self-signed certificate. */
    const conn = await adapter.connect({
      ...config,
      driverOptions: { options: { appName: 'sqb-options-merge' } },
    });
    try {
      const r = await conn.execute({
        sql: 'select app_name() as app',
        objectRows: true,
        autoCommit: true,
      });
      expect(r.rows).toStrictEqual([{ app: 'sqb-options-merge' }]);
    } finally {
      await conn.close();
    }
  });

  initAdapterTests(adapter, config);
});
