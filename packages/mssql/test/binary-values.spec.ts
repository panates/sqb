import '../src/index.js';
import { Eq, Insert, Raw, Select, Update } from '@sqb/builder';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { createTestSchema } from './_support/create-db.js';

/*
 * A Buffer used to reach the statement as its JSON text,
 * `'{"type":"Buffer","data":[...]}'`, and a binary column took that text as
 * its bytes without an error (panates/sqb#151). These read the bytes back.
 * The value holds a zero byte, 0xff, a quote and a backslash.
 */
describe('mssql:binary values', () => {
  const database = process.env.MSSQL_DATABASE || 'sqb_test';
  const bytes = Buffer.from([0, 255, 39, 92, 97]);
  const hex = '00ff275c61';
  let client: SqbClient;

  before(async () => {
    const env = process.env;
    if (env.SKIP_CREATE_DB !== 'true') await createTestSchema(database);
    client = new SqbClient({
      dialect: 'mssql',
      host: env.MSSQL_HOST,
      port: env.MSSQL_PORT ? parseInt(env.MSSQL_PORT, 10) : undefined,
      database,
      user: env.MSSQL_USER || 'sa',
      password: env.MSSQL_PASSWORD || 'Sqb_Test_2024!',
    });
    await client.execute('drop table if exists bin_values');
    await client.execute(
      'create table bin_values (k varchar(10), b varbinary(max))',
    );
  }).timeout(60000);

  after(async () => {
    await client?.execute('drop table if exists bin_values');
    await client?.close(0);
  });

  const read = async (k: string): Promise<string | undefined> => {
    const r = await client.execute(
      Select(Raw('CONVERT(varchar(max), b, 2) hx'))
        .from('bin_values')
        .where(Eq('k', k)),
      { objectRows: true },
    );
    return r.rows?.[0]?.hx?.toLowerCase();
  };

  it('should store a Buffer bound as a parameter', async () => {
    await client.execute(Insert('bin_values', { k: 'param', b: bytes }));
    expect(await read('param')).toStrictEqual(hex);
  });

  it('should store a Uint8Array bound as a parameter', async () => {
    await client.execute(
      Insert('bin_values', { k: 'u8', b: new Uint8Array(bytes) }),
    );
    expect(await read('u8')).toStrictEqual(hex);
  });

  it('should store a Buffer written as a literal', async () => {
    const { sql } = Insert('bin_values', { k: 'literal', b: bytes }).generate({
      dialect: 'mssql',
    });
    expect(sql).not.toContain('Buffer');
    await client.execute(sql);
    expect(await read('literal')).toStrictEqual(hex);
  });

  it('should update to and compare with bytes', async () => {
    const other = Buffer.from('cd');
    await client.execute(
      Update('bin_values', { b: other }).where(Eq('k', 'param')),
    );
    const r = await client.execute(
      Select('k').from('bin_values').where(Eq('b', other)),
      { objectRows: true },
    );
    expect(r.rows?.map((x: any) => x.k ?? x.K)).toStrictEqual(['param']);
  });
});
