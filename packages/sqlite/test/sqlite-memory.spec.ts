import fs from 'node:fs';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { closeMemoryDatabase, SqliteAdapter } from '../src/index.js';

describe('sqlite:in-memory databases', () => {
  const clients: SqbClient[] = [];

  const open = (database: string) => {
    const client = new SqbClient({ driver: 'sqlite', database });
    clients.push(client);
    return client;
  };

  after(async () => {
    for (const c of clients) await c.close();
    await closeMemoryDatabase(':memory:mem1');
    await closeMemoryDatabase(':memory:mem2');
    await closeMemoryDatabase(':memory:race');
  });

  it('should keep a named in-memory database in memory', async () => {
    const client = open(':memory:mem1');
    await client.execute('create table t1 (id integer primary key)');
    expect(fs.existsSync(':memory:mem1')).toBe(false);
  });

  it('should share a named in-memory database between connections', async () => {
    const client = open(':memory:mem1');
    await client.execute('insert into t1 (id) values (1)');
    const r = await client.execute('select id from t1');
    expect(r.rows).toEqual([{ id: 1 }]);
  });

  it('should keep differently named in-memory databases apart', async () => {
    const client = open(':memory:mem2');
    await expect(client.execute('select id from t1')).rejects.toThrow(
      /no such table/,
    );
  });

  it('should share one in-memory database between connections opened at the same time', async () => {
    const adapter = new SqliteAdapter();
    const [c1, c2] = await Promise.all([
      adapter.connect({ database: ':memory:race' }),
      adapter.connect({ database: ':memory:race' }),
    ]);
    try {
      await c1.execute({
        sql: 'create table t_race (id integer primary key)',
        autoCommit: true,
      });
      const r = await c2.execute({
        sql: 'select count(*) as n from t_race',
        autoCommit: true,
        objectRows: true,
      });
      expect(r.rows).toEqual([{ n: 0 }]);
    } finally {
      await c1.close();
      await c2.close();
    }
  });
});
