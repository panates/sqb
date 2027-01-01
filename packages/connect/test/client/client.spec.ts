import { DataType, Insert, Param, Select } from '@sqb/builder';
import { SqbClient, type SqbConnection } from '@sqb/connect';
import { expect } from 'expect';
import { Connection } from 'postgrejs';
import { initClient } from '../_support/init-client.js';

describe('connect:Client', () => {
  let client: SqbClient;
  const dialect = 'postgres';
  const insertedIds: any[] = [];

  before(async () => {
    client = await initClient(undefined, { writes: true });
  });

  after(async () => {
    await client.close(0);
  });

  it('should throw if no configuration argument given', () => {
    expect(
      // @ts-ignore
      () => new SqbClient(undefined),
    ).toThrow('Configuration object required');
  });

  it('should throw if adapter for driver is not registered', () => {
    expect(() => new SqbClient({ driver: 'unknown' })).toThrow(
      'No database adapter registered for',
    );
  });

  it('should initialize client with driver name', () => {
    const _client = new SqbClient({ driver: 'postgrejs' });
    expect(_client.dialect).toStrictEqual(dialect);
    expect(_client.driver).toStrictEqual('postgrejs');
  });

  it('should initialize client with dialect name', () => {
    const _client = new SqbClient({ dialect });
    expect(_client.dialect).toStrictEqual(dialect);
    expect(_client.driver).toStrictEqual('postgrejs');
  });

  it('should initialize default options', () => {
    const _client = new SqbClient({ dialect });
    const opts = _client.pool.options;
    expect(opts.acquireMaxRetries).toStrictEqual(0);
    expect(opts.acquireRetryWait).toStrictEqual(2000);
    expect(opts.acquireTimeoutMillis).toStrictEqual(0);
    expect(opts.idleTimeoutMillis).toStrictEqual(30000);
    expect(opts.max).toStrictEqual(10);
    expect(opts.min).toStrictEqual(0);
    expect(opts.minIdle).toStrictEqual(0);
    expect(opts.maxQueue).toStrictEqual(1000);
    /* Always on: `validate` also checks that the connection is still open. */
    expect(opts.validation).toStrictEqual(true);
  });

  it('should apply pool.fifo, pool.houseKeepInterval and pool.maxUses', async () => {
    const _client = new SqbClient({
      dialect,
      pool: { fifo: false, houseKeepInterval: 5000, maxUses: 7 },
    });
    try {
      expect(_client.pool.options.fifo).toStrictEqual(false);
      expect(_client.pool.options.houseKeepInterval).toStrictEqual(5000);
      expect(_client.pool.options.maxUses).toStrictEqual(7);
    } finally {
      await _client.close(0);
    }
  });

  it('should make a connection test', async () => {
    await client.test();
  });

  it('should reject a query after close() instead of reopening the pool', async () => {
    const _client = new SqbClient({ dialect });
    await _client.execute('select 1');
    await _client.close(0);
    expect(_client.isClosed).toStrictEqual(true);
    await expect(_client.execute('select 1')).rejects.toThrow('Pool is closed');
    await expect(_client.acquire()).rejects.toThrow('Pool is closed');
    expect(_client.isClosed).toStrictEqual(true);
    expect(_client.pool.size).toStrictEqual(0);
  });

  it('should execute a raw select query', async () => {
    const result = await client.execute('select * from customers', {
      objectRows: false,
    });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(Array.isArray(result.rows![0])).toBeTruthy();
    expect(result.rows![0][0]).toStrictEqual(1);
  });

  it('should execute an sqb query', async () => {
    const result = await client.execute(Select().from('customers'), {
      objectRows: false,
    });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(Array.isArray(result.rows![0])).toBeTruthy();
    expect(result.rows![0][0]).toStrictEqual(1);
  });

  it('should select() and return array rows', async () => {
    const result = await client.execute(Select().from('customers'), {
      objectRows: false,
      fetchRows: 2,
    });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(Array.isArray(result.rows![0])).toBeTruthy();
    expect(result.rows![0][0]).toStrictEqual(1);
  });

  it('should select() and return object rows', async () => {
    const result = await client.execute(Select().from('customers'), {
      fetchRows: 2,
    });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rows!.length).toStrictEqual(2);
    expect(!Array.isArray(result.rows![0])).toBeTruthy();
    expect(result.rows![0].id).toStrictEqual(1);
  });

  it('should return every row of a plain execute when fetchRows is not set', async () => {
    const result = await client.execute('select generate_series(1, 250) as n');
    expect(result.rows).toBeDefined();
    expect(result.rows!.length).toStrictEqual(250);
  });

  it('should limit returning record with fetchRows property', async () => {
    const result = await client.execute(Select().from('customers'), {
      objectRows: false,
      fetchRows: 2,
    });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rows.length).toStrictEqual(2);
    expect(Array.isArray(result.rows[0])).toBeTruthy();
    expect(result.rows[0][0]).toStrictEqual(1);
  });

  it('execute a query with parameters', async () => {
    const query = Select()
      .from('customers')
      .where({ id: Param('id') });
    const result = await client.execute(query, { params: { id: 1 } });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rows.length).toStrictEqual(1);
    expect(!Array.isArray(result.rows[0])).toBeTruthy();
    expect(result.rows[0].id).toStrictEqual(1);
  });

  it('execute a query with typed parameters', async () => {
    const query = Select()
      .from('customers')
      .where({ id: Param('id', DataType.INTEGER) });
    const result = await client.execute(query, { params: { id: '1' } });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rows.length).toStrictEqual(1);
    expect(!Array.isArray(result.rows[0])).toBeTruthy();
    expect(result.rows[0].id).toStrictEqual(1);
  });

  it('should insert record', async () => {
    const given = 'X' + Math.floor(Math.random() * 10000);
    const c = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    const result = await client.execute(
      Insert('customers', { given_name: given }),
    );
    expect(result).toBeDefined();
    expect(result.rowsAffected).toStrictEqual(1);
    const c2 = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    expect(c2).toStrictEqual(c + 1);
  });

  it('should insert record with returning', async () => {
    const given = 'X' + Math.floor(Math.random() * 10000);
    const family = 'X' + Math.floor(Math.random() * 10000);
    const query = Insert('customers', {
      given_name: given,
      family_name: family,
      city: null,
    }).returning('id');
    const result = await client.execute(query);
    expect(result).toBeDefined();
    expect(result.rowsAffected).toStrictEqual(1);
    expect(result.rows[0].id).toBeGreaterThan(0);
    insertedIds.push(result.rows[0].id);
  });

  it('should acquire(callback) acquire a new session and execute the callback', async () => {
    await client.acquire(async connection => {
      const result = await connection.execute('select * from customers', {
        objectRows: false,
        params: [],
      });
      expect(result).toBeDefined();
      expect(result.rows).toBeDefined();
      expect(Array.isArray(result.rows[0])).toBeTruthy();
      expect(result.rows[0][0]).toStrictEqual(1);
    });
  });

  it('should acquire(callback) rollback transaction on error', async () => {
    const c = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    try {
      await client.acquire(async connection => {
        await connection.startTransaction();
        await connection.execute(
          'insert into customers (given_name) values (:given)',
          {
            params: {
              given: 'John',
            },
          },
        );
        const c2 = (await connection.execute('select count(*) from customers'))
          .rows[0].count;
        expect(c2).toStrictEqual(c);
        throw new Error('any error');
      });
    } catch {
      //
    }
    const c3 = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    expect(c3).toStrictEqual(c);
  });

  it('should acquire(callback) rollback transaction if not committed', async () => {
    const c = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    try {
      await client.acquire(async connection => {
        await connection.startTransaction();
        await connection.execute(
          'insert into customers (given_name) values (:given)',
          {
            params: {
              given: 'John',
            },
          },
        );
        const c2 = (await connection.execute('select count(*) from customers'))
          .rows[0].count;
        expect(c2).toStrictEqual(c);
      });
    } catch {
      //
    }
    const c3 = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    expect(c3).toStrictEqual(c);
  });

  it('should commit can be called in execute(callback)', async () => {
    const c = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    const given = 'X' + Math.floor(Math.random() * 10000);
    await client.acquire(async connection => {
      await connection.execute(
        Insert('customers', { given_name: Param('given') }),
        { params: { given } },
      );
      const c2 = (await connection.execute('select count(*) from customers'))
        .rows[0].count;
      expect(c2).toStrictEqual(c + 1);
      await connection.commit();
    });
    const c3 = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    expect(c3).toStrictEqual(c + 1);
  });

  it('should rollback can be called in execute(callback)', async () => {
    const c = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    await client.acquire(async connection => {
      await connection.startTransaction();
      const given = 'X' + Math.floor(Math.random() * 10000);
      await connection.execute(
        Insert('customers', { given_name: Param('given') }),
        { params: { given } },
      );
      await connection.rollback();
    });
    const c2 = (await client.execute('select count(*) from customers')).rows[0]
      .count;
    expect(c2).toStrictEqual(c);
  });

  describe('acquire() options', () => {
    let defaultAutoCommit: boolean | undefined;

    beforeEach(() => (defaultAutoCommit = client.defaults.autoCommit));
    afterEach(() => (client.defaults.autoCommit = defaultAutoCommit));

    const count = async () =>
      Number(
        (await client.execute('select count(*) as n from customers')).rows![0]
          .n,
      );
    const insert = (connection: SqbConnection, autoCommit?: boolean) =>
      connection.execute(
        Insert('customers', { given_name: 'acquire-options' }),
        autoCommit == null ? undefined : { autoCommit },
      );

    it('should acquire(options) roll back uncommitted changes with "autoCommit: false"', async () => {
      const n = await count();
      const connection = await client.acquire({ autoCommit: false });
      await insert(connection);
      expect(connection.inTransaction).toStrictEqual(true);
      expect(await count()).toStrictEqual(n);
      await connection.close();
      expect(await count()).toStrictEqual(n);
    });

    it('should acquire(options) keep changes after commit()', async () => {
      const n = await count();
      const connection = await client.acquire({ autoCommit: false });
      await insert(connection);
      await connection.commit();
      await connection.close();
      expect(await count()).toStrictEqual(n + 1);
    });

    it('should acquire(callback, options) use the options', async () => {
      const n = await count();
      await client.acquire(connection => insert(connection), {
        autoCommit: false,
      });
      expect(await count()).toStrictEqual(n);
      await client.acquire(
        async connection => {
          await insert(connection);
          await connection.commit();
        },
        { autoCommit: false },
      );
      expect(await count()).toStrictEqual(n + 1);
    });

    it('should override defaults.autoCommit', async () => {
      const n = await count();
      client.defaults.autoCommit = false;
      await client.acquire(connection => insert(connection), {
        autoCommit: true,
      });
      expect(await count()).toStrictEqual(n + 1);
      await client.acquire(connection => insert(connection), {
        autoCommit: undefined,
      });
      await client.acquire(connection => insert(connection));
      expect(await count()).toStrictEqual(n + 1);
    });

    it('should let execute() options override them', async () => {
      const n = await count();
      await client.acquire(connection => insert(connection, true), {
        autoCommit: false,
      });
      expect(await count()).toStrictEqual(n + 1);
    });
  });

  it('should getDriverConnection() return the driver connection in the open transaction', async () => {
    let released!: SqbConnection;
    await client.acquire(async connection => {
      released = connection;
      const driverConnection = connection.getDriverConnection<Connection>();
      expect(driverConnection).toBeInstanceOf(Connection);
      await connection.execute(
        'create temporary table driver_copy_test (id int4, name text)',
      );
      await connection.startTransaction();
      const { rowCount } = await driverConnection!.copyFromRows(
        'driver_copy_test',
        [
          [1, 'a'],
          [2, 'b'],
        ],
      );
      expect(rowCount).toStrictEqual(2);
      const r = await connection.execute(
        'select count(*) as n from driver_copy_test',
      );
      expect(Number(r.rows[0].n)).toStrictEqual(2);
      await connection.rollback();
      const r2 = await connection.execute(
        'select count(*) as n from driver_copy_test',
      );
      expect(Number(r2.rows[0].n)).toStrictEqual(0);
      await connection.execute('drop table driver_copy_test');
    });
    expect(released.getDriverConnection()).toBeUndefined();
  });

  it('should get and set active schema of connection', async () => {
    await client.acquire(async connection => {
      const schema = await connection.getSchema();
      expect(schema).toBeDefined();
      await connection.setSchema('postgres');
      expect(await connection.getSchema()).toStrictEqual('postgres');
      await connection.setSchema(schema);
      expect(await connection.getSchema()).toStrictEqual(schema);
    });
  });

  it('should use defaults.objectRows option', async () => {
    client.defaults.objectRows = false;
    let result = await client.execute('select * from customers');
    expect(Array.isArray(result.rows[0])).toBeTruthy();
    client.defaults.objectRows = undefined;
    result = await client.execute('select * from customers');
    expect(!Array.isArray(result.rows[0])).toBeTruthy();
  });

  it('should use defaults.fieldNaming option', async () => {
    client.defaults.fieldNaming = 'lowercase';
    let result = await client.execute('select 1 as test_field');
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(!Array.isArray(result.rows[0])).toBeTruthy();
    expect(result.rows[0].test_field).toStrictEqual(1);

    client.defaults.fieldNaming = 'uppercase';
    result = await client.execute('select 1 as test_field');
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(!Array.isArray(result.rows[0])).toBeTruthy();
    expect(result.rows[0].TEST_FIELD).toStrictEqual(1);

    client.defaults.fieldNaming = 'camelcase';
    result = await client.execute('select 1 as test_field');
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(!Array.isArray(result.rows[0])).toBeTruthy();
    expect(result.rows[0].testField).toStrictEqual(1);

    client.defaults.fieldNaming = 'pascalcase';
    result = await client.execute('select 1 as test_field');
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(!Array.isArray(result.rows[0])).toBeTruthy();
    expect(result.rows[0].TestField).toStrictEqual(1);
    client.defaults.fieldNaming = undefined;
  });

  it('should set defaults.showSql option', async () => {
    client.defaults.showSql = true;
    const result = await client.execute('select * from customers');
    expect(result.query!.sql).toStrictEqual('select * from customers');
    client.defaults.showSql = undefined;
  });

  it('should set defaults.showSql option', async () => {
    client.defaults.showSql = true;
    client.defaults.autoCommit = true;
    const result = await client.execute('select * from customers');
    expect(result.query!.autoCommit).toStrictEqual(true);
    client.defaults.showSql = undefined;
  });

  it('should set defaults.ignoreNulls option', async () => {
    client.defaults.ignoreNulls = true;
    let result = await client.execute(
      Select().from('customers').where({ id: insertedIds[0] }),
    );
    expect(result.rows[0].city).toStrictEqual(undefined);
    client.defaults.ignoreNulls = undefined;
    result = await client.execute(
      Select().from('customers').where({ id: insertedIds[0] }),
    );
    expect(result.rows[0].city).toStrictEqual(null);
  });

  it('should emit `execute` event', async () => {
    let i = 0;
    const fn = () => i++;
    client.once('execute', fn);
    await client.execute('select * from customers');
    expect(i).toStrictEqual(1);
  });

  it('should emit `connection-return` event when connection returns to the pool', done => {
    client.once('connection-return', () => done());
    client.execute('select 1').catch(done);
  });
  it('should drop a field the FieldNaming function maps to no name', async () => {
    const namingStrategy = (name: string) =>
      name === 'a' ? undefined : name.toUpperCase();
    const sql = 'select 1 as a, 2 as b, 3 as c';
    let result = await client.execute(sql, { namingStrategy });
    expect(result.fields!.values().map(f => f.name)).toStrictEqual(['B', 'C']);
    expect(result.rows![0]).toStrictEqual({ B: 2, C: 3 });
    result = await client.execute(sql, { namingStrategy, objectRows: false });
    expect(result.rows![0]).toStrictEqual([2, 3]);
  });

  it('should report a released connection in getSchema()', async () => {
    const connection = await client.acquire();
    connection.release();
    await expect(connection.getSchema()).rejects.toThrow(
      "Can't get schema, because connection is released",
    );
  });
});
