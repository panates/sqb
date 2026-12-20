import {
  Case,
  Desc,
  Eq,
  Field,
  In,
  Not,
  NotIn,
  Or,
  Param,
  Raw,
} from '@sqb/builder';
import { Entity, SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { Country } from '../../_support/country.entity.js';
import { Customer } from '../../_support/customer.entity.js';
import { initClient } from '../../_support/init-client.js';

describe('connect:Repository.findMany()', () => {
  let client: SqbClient;

  before(async () => {
    client = await initClient();
  });

  after(async () => {
    await client.close(0);
  });

  it('should return only non exclusive if "projection" option is null', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({ limit: 1 });
    expect(rows).toBeDefined();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].id).toBeDefined();
    expect(rows[0].givenName).toBeDefined();
    expect(rows[0].familyName).toBeDefined();
    expect(rows[0].country).toBeUndefined();
    expect(rows[0].birthDate).toBeUndefined();
  });

  it('should limit rows in the sql, not only when fetching', async () => {
    const repo = client.getRepository(Customer);
    let request: any = {};
    client.once('execute', req => (request = req));
    const rows = await repo.findMany({
      projection: ['id'],
      sort: ['id'],
      limit: 5,
      offset: 10,
    });
    expect(request.sql).toStrictEqual(
      'select T.ID as T_ID from customers T order by T.ID LIMIT 5 OFFSET 10',
    );
    expect(rows.map(r => r.id)).toStrictEqual([11, 12, 13, 14, 15]);
  });

  it('should return embedded fields', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({ limit: 1 });
    expect(rows).toBeDefined();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].name).toBeDefined();
    expect(rows[0].name!.given).toBeDefined();
    expect(rows[0].name!.family).toBeDefined();
  });

  it('should return embedded fields with prefix', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({ filter: { id: 1 } });
    expect(rows).toBeDefined();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].address).toBeDefined();
    expect(rows[0].address!.city).toBeDefined();
    expect(rows[0].address!.street).toBeDefined();
  });

  it('should return embedded sub fields', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({ limit: 1, projection: ['name.given'] });
    expect(rows).toBeDefined();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].name).toBeDefined();
    expect(Object.keys(rows[0].name!)).toStrictEqual(['given']);
  });

  it('should return json field as embedded element', async () => {
    const repo = client.getRepository(Customer);
    const row = await repo.findById(1, { projection: ['customData'] });
    expect(row).toBeDefined();
    expect(row!.customData).toBeDefined();
    expect(typeof row!.customData).toStrictEqual('object');
  });

  it('should return requested fields if "projection" option set', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({
      limit: 1,
      projection: ['id', 'givenName'],
    });
    expect(rows).toBeDefined();
    expect(Object.keys(rows[0])).toStrictEqual(['id', 'givenName']);
  });

  it('should return data columns plus elements specified in "include" option', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({
      limit: 1,
      projection: ['+birthDate'],
    });
    expect(rows).toBeDefined();
    expect(rows[0].givenName).toBeDefined();
    expect(rows[0].familyName).toBeDefined();
    expect(rows[0].birthDate).toBeDefined();
  });

  it('should exclude exclusive fields if not included', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({ limit: 1 });
    expect(rows).toBeDefined();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].country).toBeUndefined();
  });

  it('should exclude result fields', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({
      limit: 1,
      projection: ['+country', '-familyName', 'country.-code'],
    });
    expect(rows).toBeDefined();
    expect(rows[0].givenName).toBeDefined();
    expect(rows[0].familyName).toBeUndefined();
    expect(typeof rows[0].country).toStrictEqual('object');
    expect(rows[0].country!.code).toBeUndefined();
    expect(rows[0].country!.name).toBeDefined();
  });

  it('should exclude hidden elements', async () => {
    const repo = client.getRepository(Country);
    let rows = await repo.findMany({ limit: 1 });
    expect(rows).toBeDefined();
    expect(rows[0].phoneCode).toBeDefined();
    const col = Entity.getColumnField(Country, 'phoneCode');
    col!.hidden = true;
    rows = await repo.findMany({ limit: 1 });
    expect(rows).toBeDefined();
    expect(rows[0].phoneCode).toBeUndefined();
    delete col!.hidden;
  });

  it('should filter with Operator', async () => {
    const repo = client.getRepository<Country>(Country);
    const rows = await repo.findMany({ filter: Eq('continentCode', 'AM') });
    expect(rows.length).toStrictEqual(2);
    expect(rows[0].code).toStrictEqual('CA');
    expect(rows[1].code).toStrictEqual('US');
  });

  it('should filter with plain object', async () => {
    const repo = client.getRepository<Country>(Country);
    const rows = await repo.findMany({ filter: { continentCode: 'AM' } });
    expect(rows.length).toStrictEqual(2);
    expect(rows[0].code).toStrictEqual('CA');
    expect(rows[1].code).toStrictEqual('US');
  });

  it('should filter if field name different than property name', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({
      filter: {
        givenName: Param('givenName'),
        familyName: 'Marsh',
      },
      params: {
        givenName: 'Belle',
      },
    });
    expect(rows.length).toStrictEqual(1);
    expect(rows[0].id).toStrictEqual(3);
  });

  it('should filter by embedded sub element', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({
      filter: {
        'address.city': Param('city'),
      },
      params: {
        city: 'Dallas',
      },
    });
    for (const row of rows) {
      expect(row.address).toBeDefined();
      expect(row.address!.city).toStrictEqual('Dallas');
    }
  });

  it('should limit result rows', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({
      sort: ['id'],
      limit: 5,
    });
    expect(rows).toBeDefined();
    expect(rows.length).toStrictEqual(5);
    expect(rows[0].id).toStrictEqual(1);
    expect(rows[4].id).toStrictEqual(5);
  });

  it('should start from given offset', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({
      sort: ['id'],
      limit: 5,
      offset: 10,
    });
    expect(rows).toBeDefined();
    expect(rows.length).toStrictEqual(5);
    expect(rows[0].id).toStrictEqual(11);
    expect(rows[4].id).toStrictEqual(15);
  });

  it('should sort result rows', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({ sort: ['-id'] });
    const arr1 = rows.map(x => x.id);
    const arr2 = [...arr1];
    arr2.sort((a, b) => b! - a!);
    expect(arr1).toStrictEqual(arr2);
  });

  it('should sort by data columns only ', async () => {
    const repo = client.getRepository(Customer);
    return expect(() => repo.findMany({ sort: ['country'] })).rejects.toThrow(
      'Can not sort by',
    );
  });

  it('should sort by embedded sub element', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({ sort: ['name.given', 'name.family'] });
    const arr1 = rows.map(x => x.name!.given);
    const arr2 = [...arr1];
    arr2.sort((a, b) => {
      if (a!.toLowerCase() < b!.toLowerCase()) return -1;
      if (a!.toLowerCase() > b!.toLowerCase()) return 1;
      return 0;
    });
    expect(arr1).toStrictEqual(arr2);
  });

  it('should return distinct results', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({
      projection: ['countryCode'],
      distinct: true,
    });
    expect(rows).toBeDefined();
    const a = rows.map(customer => customer.countryCode);
    // Create distinct array
    const b = a.filter((v, i, arr) => arr.indexOf(v) === i);
    expect(a).toStrictEqual(b);
  });

  it('should apply "parse"', async () => {
    const repo = client.getRepository(Customer);
    const rows = await repo.findMany({ sort: ['id'], limit: 10 });
    expect(rows[0].gender).toStrictEqual('Male');
    expect(rows[1].gender).toStrictEqual('Female');
  });

  it('should sort by an SQL expression', async () => {
    /* A ranking cannot be written as a field path, so `sort` takes an SQL
       element too. The value inside it is bound, not interpolated:
       `SqbConnection` always generates with `strictParams`. */
    const repo = client.getRepository(Customer);
    let request: any;
    client.once('execute', req => (request = req));
    const rank = Case().when(Eq('T.id', 3)).then(0).else(1);
    const rows = await repo.findMany({
      projection: ['id'],
      sort: [rank, 'id'],
      limit: 3,
    });
    expect(request.sql).toStrictEqual(
      'select T.ID as T_ID from customers T' +
        ' order by case when T.id = $1 then 0 else 1 end, T.ID LIMIT 3',
    );
    expect(request.params).toStrictEqual([3]);
    /* Row 3 first, then the rest in id order. */
    expect(rows.map(r => r.id)).toStrictEqual([3, 1, 2]);
  });

  it('should sort by an SQL expression, descending', async () => {
    const repo = client.getRepository(Customer);
    let request: any;
    client.once('execute', req => (request = req));
    const rows = await repo.findMany({
      projection: ['id'],
      sort: [Desc(Raw('T.id % 10')), Desc(Field('T.id'))],
      limit: 2,
    });
    expect(request.sql).toStrictEqual(
      'select T.ID as T_ID from customers T order by T.id % 10 desc, T.id desc LIMIT 2',
    );
    /* Highest `id % 10` first: 99 and 89 both give 9, so the id breaks the tie. */
    expect(rows.map(r => r.id)).toStrictEqual([99, 89]);
  });

  it('should exclude every listed value with NotIn', async () => {
    const repo = client.getRepository(Customer);
    const total = await repo.count();
    let request: any;
    client.once('execute', req => (request = req));
    const rows = await repo.findMany({
      projection: ['id'],
      filter: NotIn('id', [1, 2]),
      limit: 1000,
    });
    /* `!= ANY` would be true for a row unless it equals every element. */
    expect(request.sql).toStrictEqual(
      'select T.ID as T_ID from customers T where T.ID != ALL($1) LIMIT 1000',
    );
    expect(request.params).toStrictEqual([[1, 2]]);
    const ids = rows.map(r => r.id);
    expect(ids).not.toContain(1);
    expect(ids).not.toContain(2);
    expect(rows.length).toStrictEqual(total - 2);
  });

  it('should map property names to columns inside Not()', async () => {
    const repo = client.getRepository(Customer);
    const excluded = ['DE', 'US'];
    let request: any;
    client.once('execute', req => (request = req));
    const rows = await repo.findMany({
      projection: ['id', 'countryCode'],
      filter: Not(In('countryCode', excluded)),
      limit: 1000,
    });
    expect(request.sql).toStrictEqual(
      'select T.ID as T_ID, T.COUNTRY_CODE as T_COUNTRY_CODE from customers T' +
        ' where not T.country_code = ANY($1) LIMIT 1000',
    );
    const matching = await repo.count({
      filter: In('countryCode', excluded),
    });
    expect(matching).toBeGreaterThan(0);
    expect(rows.length).toStrictEqual((await repo.count()) - matching);
    for (const row of rows) expect(excluded).not.toContain(row.countryCode);
  });

  it('should map property names inside Not() of a group and of an association path', async () => {
    const repo = client.getRepository(Customer);
    let request: any;
    client.once('execute', req => (request = req));
    await repo.findMany({
      projection: ['id'],
      filter: Not(Or(Eq('countryCode', 'DE'), Eq('countryCode', 'US'))),
      limit: 1,
    });
    expect(request.sql).toStrictEqual(
      'select T.ID as T_ID from customers T' +
        ' where not (T.country_code = $1 or T.country_code = $2) LIMIT 1',
    );

    client.once('execute', req => (request = req));
    const rows = await repo.findMany({
      projection: ['id', 'countryCode'],
      filter: Not(Eq('country.phoneCode', '+1')),
      limit: 1000,
    });
    expect(request.sql).toStrictEqual(
      'select T.ID as T_ID, T.COUNTRY_CODE as T_COUNTRY_CODE from customers T' +
        ' where not exists (select 1 from countries K' +
        ' where K.code = T.country_code and K.phone_code = $1) LIMIT 1000',
    );
    const matching = await repo.count({
      filter: Eq('country.phoneCode', '+1'),
    });
    expect(matching).toBeGreaterThan(0);
    expect(rows.length).toStrictEqual((await repo.count()) - matching);
  });
});
