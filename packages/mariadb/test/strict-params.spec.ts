import '../src/index.js';
import { Eq, Insert, Param, Select, Update } from '@sqb/builder';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { createTestSchema } from './_support/create-db.js';

/*
 * `SqbConnection` generates every query with `strictParams`, which turns a
 * plain value into a parameter `@sqb/builder` names itself. That name
 * used to be `P$_1`, and the driver's own named-placeholder support stops a
 * name at the `$`, so these queries all failed to execute ("Parameter named P is not set") until the generated name was made
 * driver-portable. Nothing here is exotic: it is what any caller writes.
 */
describe('mariadb:strict parameters', () => {
  const database = process.env.MARIADB_DATABASE || 'sqb_test';
  let client: SqbClient;

  before(async () => {
    await createTestSchema(database);
    const env = process.env;
    client = new SqbClient({
      dialect: 'mariadb',
      host: env.MARIADB_HOST,
      /* 3307, matching packages/mariadb/docker-compose.yml - the driver's
         own 3306 would hit the mysql container instead. */
      port: env.MARIADB_PORT ? parseInt(env.MARIADB_PORT, 10) : 3307,
      database,
      user: env.MARIADB_USER || 'root',
      password: env.MARIADB_PASSWORD,
    });
    await client.execute('drop table if exists strict_p');
    await client.execute(
      'create table strict_p (id int, name varchar(20), city varchar(20))',
    );
  }).timeout(30000);

  after(async () => {
    await client?.execute('drop table if exists strict_p');
    await client?.close(0);
  });

  it('should insert a row whose values are plain', async () => {
    const r = await client.execute(
      Insert('strict_p', { id: 1, name: 'abc', city: 'ankara' }),
    );
    expect(r.rowsAffected).toStrictEqual(1);
  });

  it('should compare against a plain value', async () => {
    const r = await client.execute(
      Select().from('strict_p').where(Eq('name', 'abc')),
      { objectRows: true },
    );
    expect(r.rows).toStrictEqual([{ id: 1, name: 'abc', city: 'ankara' }]);
  });

  it('should update with a plain value', async () => {
    const u = await client.execute(
      Update('strict_p', { city: 'izmir' }).where(Eq('id', 1)),
    );
    expect(u.rowsAffected).toStrictEqual(1);
    const r = await client.execute(
      Select('city').from('strict_p').where(Eq('id', 1)),
      { objectRows: true },
    );
    expect(r.rows).toStrictEqual([{ city: 'izmir' }]);
  });

  it('should mix a generated parameter with one the caller named', async () => {
    const r = await client.execute(
      Select()
        .from('strict_p')
        .where(Eq('name', 'abc'), Eq('city', Param('c'))),
      { params: { c: 'izmir' }, objectRows: true },
    );
    expect((r.rows as any[]).length).toStrictEqual(1);
  });

  it('should bind a parameter used twice at both places', async () => {
    const r = await client.execute(`select :v as a, :v as b`, {
      params: { v: 7 },
      objectRows: true,
    });
    expect(r.rows).toStrictEqual([{ a: 7, b: 7 }]);
  });

  it('should leave a :name-shaped run inside a string literal alone', async () => {
    const r = await client.execute(`select ':notaparam' as a, :v as b`, {
      params: { v: 1 },
      objectRows: true,
    });
    expect(r.rows).toStrictEqual([{ a: ':notaparam', b: 1 }]);
  });
});
