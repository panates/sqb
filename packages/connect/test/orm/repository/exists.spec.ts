import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { Country } from '../../_support/country.entity.js';
import { initClient } from '../../_support/init-client.js';

describe('connect:Repository.exists()', () => {
  let client: SqbClient;

  before(async () => {
    client = await initClient();
  });

  after(async () => {
    await client.close(0);
  });

  it('should return true if any record exists by id', async () => {
    const repo = client.getRepository<Country>(Country);
    const c = await repo.exists('TR');
    expect(c).toStrictEqual(true);
  });

  it('should return true if any record exists with given filter', async () => {
    const repo = client.getRepository<Country>(Country);
    const c = await repo.exists('TR', { filter: { continentCode: 'None' } });
    expect(c).toStrictEqual(false);
  });
  it('should read at most one row', async () => {
    const repo = client.getRepository<Country>(Country);
    const sqls: string[] = [];
    const listener = req => sqls.push(req.sql);
    client.on('execute', listener);
    try {
      expect(await repo.exists('TR')).toStrictEqual(true);
      expect(await repo.existsOne()).toStrictEqual(true);
    } finally {
      client.off('execute', listener);
    }
    expect(sqls.length).toStrictEqual(2);
    for (const sql of sqls) expect(sql).toMatch(/limit 1\b/i);
  });
});
