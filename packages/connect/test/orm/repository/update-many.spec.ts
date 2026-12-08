import { Eq, In, Param } from '@sqb/builder';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { Customer } from '../../_support/customer.entity.js';
import { initClient } from '../../_support/init-client.js';
import { createCustomer } from './update.spec.js';

describe('connect:Repository.updateMany()', () => {
  let client: SqbClient;

  before(async () => {
    client = await initClient(undefined, { writes: true });
  });

  after(async () => {
    await client.close(0);
  });

  it('should update multiple rows', async () => {
    const oldCity = 'C' + Math.trunc(Math.random() * 10000);
    const ids: number[] = [];
    for (let i = 0; i < 10; i++) {
      const customer = await createCustomer(client, { city: oldCity });
      ids.push(customer!.id!);
    }
    const repo = client.getRepository(Customer);
    const newCity = 'C' + Math.trunc(Math.random() * 10000);
    const count = await repo.updateMany(
      { city: newCity },
      { filter: In('id', ids) },
    );
    expect(count).toStrictEqual(ids.length);
    const rows = await repo.findMany({ filter: In('id', ids) });
    for (const row of rows) {
      expect(row.city).toStrictEqual(newCity);
    }
  });
  it('should run on options.connection, inside its transaction', async () => {
    const oldCity = 'C' + Math.trunc(Math.random() * 10000);
    const customer = await createCustomer(client, { city: oldCity });
    const repo = client.getRepository(Customer);
    await client.acquire(async connection => {
      await connection.startTransaction();
      const count = await repo.updateMany(
        { city: 'Changed' },
        { filter: Eq('id', customer.id), connection },
      );
      expect(count).toStrictEqual(1);
      await connection.rollback();
    });
    const row = await repo.findById(customer.id);
    expect(row!.city).toStrictEqual(oldCity);
  });

  it('should accept object params for the filter', async () => {
    const customer = await createCustomer(client);
    const repo = client.getRepository(Customer);
    const newCity = 'C' + Math.trunc(Math.random() * 10000);
    const count = await repo.updateMany(
      { city: newCity },
      {
        filter: Eq('id', Param('customerId')),
        params: { customerId: customer.id },
      },
    );
    expect(count).toStrictEqual(1);
    const row = await repo.findById(customer.id);
    expect(row!.city).toStrictEqual(newCity);
  });

  it('should apply prettyPrint', async () => {
    const customer = await createCustomer(client);
    const repo = client.getRepository(Customer);
    const sqls: string[] = [];
    const listener = req => sqls.push(req.sql);
    client.on('execute', listener);
    try {
      await repo.updateMany(
        { city: 'X' },
        { filter: Eq('id', customer.id), prettyPrint: true },
      );
    } finally {
      client.off('execute', listener);
    }
    expect(sqls[0]).toContain('\n');
  });
});
