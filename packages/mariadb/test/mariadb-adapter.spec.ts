import { initAdapterTests } from '@sqb/adapter-tests';
import { expect } from 'expect';
import { MariadbAdapter } from '../src/mariadb-adapter.js';
import { createTestSchema } from './_support/create-db.js';

describe('mariadb:MariadbAdapter', () => {
  const adapter = new MariadbAdapter();
  const database = process.env.MARIADB_DATABASE || 'sqb_test';

  if (process.env.SKIP_CREATE_DB !== 'true') {
    before(async () => {
      await createTestSchema(database);
    }).timeout(30000);
  }

  const env = process.env;
  const config = {
    host: env.MARIADB_HOST,
    // Defaults to 3307, matching packages/mariadb/docker-compose.yml - the
    // driver's own default (3306) would silently hit the mysql test
    // container instead, which doesn't understand RETURNING.
    port: env.MARIADB_PORT ? parseInt(env.MARIADB_PORT, 10) : 3307,
    database,
    user: env.MARIADB_USER || 'root',
    password: env.MARIADB_PASSWORD,
  };

  it('should close the driver connection when the session time zone cannot be set', async () => {
    const conn = await adapter.connect(config);
    const connectionCount = async () => {
      const r = await conn.execute({
        sql: 'select count(*) from information_schema.processlist',
        autoCommit: true,
      });
      return Number(r.rows![0][0]);
    };
    try {
      const before = await connectionCount();
      await expect(
        adapter.connect({
          ...config,
          driverOptions: { sessionTimeZone: 'Not/AZone' },
        }),
      ).rejects.toThrow();
      /* The server drops a closed connection's thread a moment later. */
      let after = await connectionCount();
      for (let i = 0; i < 20 && after > before; i++) {
        await new Promise(resolve => setTimeout(resolve, 50));
        after = await connectionCount();
      }
      expect(after).toStrictEqual(before);
    } finally {
      await conn.close();
    }
  });

  initAdapterTests(adapter, config);
});
