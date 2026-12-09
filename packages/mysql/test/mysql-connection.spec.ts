import type { Adapter, ClientConfiguration } from '@sqb/connect';
import { expect } from 'expect';
import { MysqlAdapter } from '../src/mysql-adapter.js';
import { createTestSchema } from './_support/create-db.js';

describe('mysql:MysqlConnection', () => {
  const adapter = new MysqlAdapter();
  const database = process.env.MYSQL_DATABASE || 'sqb_test';
  const env = process.env;
  const config: ClientConfiguration = {
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT ? parseInt(env.MYSQL_PORT, 10) : undefined,
    database,
    user: env.MYSQL_USER || 'root',
    password: env.MYSQL_PASSWORD,
  };
  let conn: Adapter.Connection;

  before(async () => {
    if (process.env.SKIP_CREATE_DB !== 'true') await createTestSchema(database);
    conn = await adapter.connect(config);
  });

  after(async () => {
    await conn?.close();
  });

  async function connectionCount(): Promise<number> {
    const r = await conn.execute({
      sql: 'select count(*) from information_schema.processlist',
      autoCommit: true,
    });
    return Number(r.rows![0][0]);
  }

  it('should close the driver connection when the session time zone cannot be set', async () => {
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
  });

  it('should let the connection run queries after a cursor is closed early', async () => {
    const r = await conn.execute({
      sql:
        'select a.column_name from information_schema.columns a, ' +
        'information_schema.columns b limit 200000',
      cursor: true,
      autoCommit: true,
    });
    const rows = await r.cursor!.fetch(5);
    expect(rows?.length).toStrictEqual(5);
    await r.cursor!.close();
    const r2 = await conn.execute({ sql: 'select 1', autoCommit: true });
    expect(r2.rows).toStrictEqual([[1]]);
  }).timeout(5000);

  it('should read back an UPDATE ... RETURNING row when the WHERE starts on a new line', async () => {
    await conn.execute({
      sql: 'drop table if exists sqb_upd_ret',
      autoCommit: true,
    });
    await conn.execute({
      sql: 'create table sqb_upd_ret (id int primary key, v varchar(10))',
      autoCommit: true,
    });
    try {
      await conn.execute({
        sql: "insert into sqb_upd_ret values (1, 'a'), (2, 'b')",
        autoCommit: true,
      });
      const r = await conn.execute({
        sql: "update sqb_upd_ret set v = 'z'\nWHERE\n  id = 2",
        autoCommit: true,
        objectRows: true,
        returningFields: [{ field: 'id' }, { field: 'v' }],
      });
      expect(r.rowsAffected).toStrictEqual(1);
      expect(r.rows).toStrictEqual([{ id: 2, v: 'z' }]);
    } finally {
      await conn.execute({ sql: 'drop table sqb_upd_ret', autoCommit: true });
    }
  });
});
