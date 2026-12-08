import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Eq, Update } from '@sqb/builder';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { SqliteAdapter } from '../src/index.js';

describe('sqlite:SqliteConnection', () => {
  let dir: string;
  let client: SqbClient;

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sqb-sqlite-'));
    client = new SqbClient({
      driver: 'sqlite',
      database: path.join(dir, 'test.db'),
    });
  });

  after(async () => {
    await client.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('should run a statement that has no result set', async () => {
    await client.execute('create table t1 (id integer primary key, v text)');
    await client.execute("insert into t1 (id, v) values (1, 'a')");
    const r = await client.execute('select v from t1 where id = 1');
    expect(r.rows).toEqual([{ v: 'a' }]);
  });

  it('should report rows affected by "insert or replace"', async () => {
    const r = await client.execute(
      "insert or replace into t1 (id, v) values (1, 'b')",
    );
    expect(r.rowsAffected).toStrictEqual(1);
    const r2 = await client.execute('select v from t1 where id = 1');
    expect(r2.rows).toEqual([{ v: 'b' }]);
  });

  it('should emulate "update ... returning" with the set values bound as params', async () => {
    const r = await client.execute(
      Update('t1', { v: 'c' }).where(Eq('id', 1)).returning('id', 'v'),
    );
    expect(r.rowsAffected).toStrictEqual(1);
    expect(r.rows).toEqual([{ id: 1, v: 'c' }]);
  });

  it('should share one file handle between connections opened at the same time', async () => {
    const adapter = new SqliteAdapter();
    const database = path.join(dir, 'race.db');
    const [c1, c2] = await Promise.all([
      adapter.connect({ database }),
      adapter.connect({ database }),
    ]);
    const handle = (c1 as any).intlcon;
    expect((c2 as any).intlcon).toBe(handle);
    await c1.close();
    /* The handle stays open while the second connection uses it. */
    const r = await c2.execute({
      sql: 'select 1 as n',
      autoCommit: true,
      objectRows: true,
    });
    expect(r.rows).toEqual([{ n: 1 }]);
    await c2.close();
    const c3 = await adapter.connect({ database });
    expect((c3 as any).intlcon).not.toBe(handle);
    await c3.close();
  });

  it('should read back an UPDATE ... RETURNING row when the WHERE starts on a new line', async () => {
    const adapter = new SqliteAdapter();
    const conn = await adapter.connect({
      database: path.join(dir, 'test.db'),
    });
    try {
      await conn.execute({
        sql: 'create table upd_ret (id integer primary key, v text)',
        autoCommit: true,
      });
      await conn.execute({
        sql: "insert into upd_ret (id, v) values (1, 'a'), (2, 'b')",
        autoCommit: true,
      });
      const r = await conn.execute({
        sql: "update upd_ret set v = 'z'\nWHERE\n  id = 2",
        autoCommit: true,
        objectRows: true,
        returningFields: [{ field: 'id' }, { field: 'v' }],
      });
      expect(r.rowsAffected).toStrictEqual(1);
      expect(r.rows).toEqual([{ id: 2, v: 'z' }]);
    } finally {
      await conn.close();
    }
  });
});
