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
    await closeMemoryDatabase(':memory:mem-3.x');
    await closeMemoryDatabase(':memory:shared name/4');
    // The old name check opened these as files in the working directory.
    for (const f of [':memory:mem-3.x', ':memory:shared name/4'])
      fs.rmSync(f, { force: true, recursive: true });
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

  it('should keep an in-memory database whose name has punctuation in memory', async () => {
    const client = open(':memory:mem-3.x');
    await client.execute('create table t3 (id integer primary key)');
    expect(fs.existsSync(':memory:mem-3.x')).toBe(false);
  });

  it('should share and close an in-memory database whose name has punctuation', async () => {
    const name = ':memory:shared name/4';
    const adapter = new SqliteAdapter();
    const c1 = await adapter.connect({ database: name });
    const c2 = await adapter.connect({ database: name });
    try {
      await c1.execute({
        sql: 'create table t4 (id integer primary key)',
        autoCommit: true,
      });
      await c1.execute({
        sql: 'insert into t4 (id) values (1)',
        autoCommit: true,
      });
      const r = await c2.execute({
        sql: 'select id from t4',
        autoCommit: true,
        objectRows: true,
      });
      expect(r.rows).toEqual([{ id: 1 }]);
    } finally {
      await c1.close();
      await c2.close();
    }
    // Closing the connections keeps the data; closeMemoryDatabase drops it.
    const c3 = await adapter.connect({ database: name });
    try {
      const r = await c3.execute({
        sql: 'select count(*) as n from t4',
        autoCommit: true,
        objectRows: true,
      });
      expect(r.rows).toEqual([{ n: 1 }]);
    } finally {
      await c3.close();
    }
    await closeMemoryDatabase(name);
    const c4 = await adapter.connect({ database: name });
    try {
      await expect(
        c4.execute({ sql: 'select id from t4', autoCommit: true }),
      ).rejects.toThrow(/no such table/);
    } finally {
      await c4.close();
    }
  });
});
