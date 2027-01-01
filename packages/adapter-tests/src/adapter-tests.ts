import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DataType, Insert, Param, Query, Select, Update } from '@sqb/builder';
import {
  type Adapter,
  AdapterRegistry,
  type ClientConfiguration,
  type QueryRequest,
} from '@sqb/connect';
import { expect } from 'expect';

/**
 * The test data tables, in the order they must be inserted so that every
 * foreign key finds its parent row.
 */
export const testDataTables = [
  'continents',
  'countries',
  'customers',
  'customer_details',
  'customer_vip_details',
  'tags',
  'customer_tags',
  'parents',
  'children',
  'grandchildren',
] as const;

/** One of the {@link testDataTables}. */
export type TestDataTable = (typeof testDataTables)[number];

/**
 * Registers the shared SQB adapter test suite with mocha: connecting,
 * schemas, selects, cursors, `fetchRows`, `fetchAsString`, inserts and
 * updates with `returning`, named parameters and transactions. Call it inside
 * a `describe()` block; tests that need an optional adapter feature run only
 * when `adapter.features` declares it.
 *
 * The database must already hold the test schema with the test data loaded
 * (see the package README and {@link getInsertSQLsForTestData}). Some tests
 * insert and update rows in `customers`, so give the suite its own schema or
 * database.
 *
 * @param adapter - The adapter under test. It is registered before the suite
 *   and unregistered after it.
 * @param config - The client configuration the suite connects with (host,
 *   database, credentials, `schema`); `driver` and `pool` are set by the suite.
 */
export function initAdapterTests(
  adapter: Adapter,
  config?: Partial<ClientConfiguration>,
) {
  let connection!: Adapter.Connection;
  let lastInsertId;
  const clientConfig: ClientConfiguration = {
    ...config,
    driver: adapter.driver,
    pool: {
      validation: true,
      max: 1,
    },
  };

  before(() => AdapterRegistry.register(adapter));
  after(() => AdapterRegistry.unRegister(adapter));
  afterEach(() => connection && connection.close());

  async function adapterExecute(
    query: Query | string,
    opts?: Partial<QueryRequest>,
  ): Promise<Adapter.Response & { objRows: any[] }> {
    let params = opts?.params;
    let sql: string | undefined;
    let returningFields = opts?.returningFields;
    if (typeof query === 'string') {
      sql = query;
    } else {
      const q = query.generate({
        dialect: adapter.dialect,
        params: opts?.params,
      });
      sql = q.sql;
      params = q.params;
      returningFields = q.returningFields ?? returningFields;
    }
    const request = {
      ...opts,
      sql,
      params,
      returningFields,
      normalizeNamedParams: typeof query === 'string',
      autoCommit: !(opts?.autoCommit === false),
    };

    const result: any = await connection.execute(request);
    result.sql = request.sql;
    result.params = request.params;
    if (result.rows) {
      result.objRows = result.rows.reduce((target, row) => {
        const r: any = {};
        for (const [i, f] of result.fields.entries()) {
          r[f.fieldName.toLowerCase()] =
            result.rowType === 'array' ? row[i] : row[f.fieldName];
        }
        target.push(r);
        return target;
      }, []);
    }

    return result;
  }

  it(
    'should create connection instance with ' + adapter.driver + ' driver',
    async () => {
      connection = await adapter.connect(clientConfig);
      expect(connection).toBeDefined();
    },
  ).timeout(10000);

  if (adapter.features?.schema) {
    it('should set active working schema', async () => {
      connection = await adapter.connect(clientConfig);
      expect(clientConfig.schema).toBeDefined();
      await expect(
        connection.setSchema!(clientConfig.schema || ''),
      ).resolves.not.toThrow();
    });

    it('should get active working schema', async () => {
      connection = await adapter.connect(clientConfig);
      expect((await connection.getSchema!()).toUpperCase()).toStrictEqual(
        (clientConfig.schema || '').toUpperCase(),
      );
    });
  }

  it('should execute a select query and return fields and rows (objectRows=false)', async () => {
    connection = await adapter.connect(clientConfig);
    const query = Select('id').from('customers').orderBy('id').limit(10);
    const result = await adapterExecute(query, { objectRows: false });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rows!.length).toBeGreaterThan(0);
    expect(result.rowType).toBeDefined();
    expect(result.fields).toBeDefined();
    expect(result.objRows[0].id).toStrictEqual(1);
  });

  it('should execute a select query and return fields and rows (objectRows=true)', async () => {
    connection = await adapter.connect(clientConfig);
    const query = Select('id').from('customers').orderBy('id');
    const result = await adapterExecute(query, { objectRows: true });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rows!.length).toBeGreaterThan(0);
    expect(result.fields).toBeDefined();
    expect(result.objRows[0].id).toStrictEqual(1);
  });

  it('should return cursor', async () => {
    if (!adapter.features?.cursor) {
      return;
    }
    connection = await adapter.connect(clientConfig);
    const query = Select('id').from('customers').orderBy('id');
    const result = await adapterExecute(query, {
      objectRows: false,
      cursor: true,
    });
    expect(result).toBeDefined();
    expect(result.rowType).toBeDefined();
    expect(result.fields).toBeDefined();
    expect(result.cursor).toBeDefined();
    const rows = await result.cursor!.fetch(1);
    expect(rows).toBeDefined();
    expect(rows!.length).toStrictEqual(1);
    if (result.rowType === 'array') expect(rows![0][0]).toStrictEqual(1);
    else expect(rows![0][result.fields![0].fieldName]).toStrictEqual(1);
  });

  it('should fetchRows option limit row count', async () => {
    connection = await adapter.connect(clientConfig);
    const query = Select('id').from('customers').orderBy('id');
    const result = await adapterExecute(query, {
      objectRows: false,
      fetchRows: 5,
    });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rows!.length).toStrictEqual(5);
  });

  it('should return every row when fetchRows is not set', async () => {
    connection = await adapter.connect(clientConfig);
    // The seeded customers have ids 1-100; the cross join yields 300 rows.
    const result = await adapterExecute(
      'select c1.id from customers c1, customers c2 where c1.id <= 100 and c2.id <= 3',
      { objectRows: false },
    );
    expect(result.rows).toBeDefined();
    expect(result.rows!.length).toStrictEqual(300);
  });

  if (adapter.features?.fetchAsString?.includes(DataType.DATE)) {
    it('should fetch date fields as string (fetchAsString)', async () => {
      connection = await adapter.connect(clientConfig);
      const query = Select('birth_date').from('customers');
      const result = await adapterExecute(query, {
        objectRows: false,
        fetchRows: 1,
        fetchAsString: [DataType.DATE],
      });
      expect(result).toBeDefined();
      expect(result.rows).toBeDefined();
      expect(result.rows!.length).toStrictEqual(1);
      expect(typeof result.rows![0][0]).toStrictEqual('string');
    });
  }

  if (adapter.features?.fetchAsString?.includes(DataType.TIMESTAMP)) {
    it('should fetch timestamp fields as string (fetchAsString)', async () => {
      connection = await adapter.connect(clientConfig);
      const query = Select('created_at').from('customers');
      const result = await adapterExecute(query, {
        objectRows: false,
        fetchRows: 1,
        fetchAsString: [DataType.TIMESTAMP],
      });
      expect(result).toBeDefined();
      expect(result.rows).toBeDefined();
      expect(result.rows!.length).toStrictEqual(1);
      expect(typeof result.rows![0][0]).toStrictEqual('string');
    });
  }

  it('should return error if sql is invalid', async () => {
    connection = await adapter.connect(clientConfig);
    await expect(() =>
      connection.execute({ sql: 'invalid sql' }),
    ).rejects.toBeDefined();
  });

  it('should return error if sql is invalid in cursor mode', async () => {
    if (!adapter.features?.cursor) return;
    connection = await adapter.connect(clientConfig);
    await expect(
      connection.execute({ sql: 'select * from no_such_table', cursor: true }),
    ).rejects.toBeDefined();
  });

  it('should insert record with returning', async () => {
    connection = await adapter.connect(clientConfig);
    const givenName = 'X' + Math.floor(Math.random() * 1000000);
    const familyName = 'X' + Math.floor(Math.random() * 1000000);
    const query = Insert('customers', {
      given_name: givenName,
      family_name: familyName,
    }).returning('id');
    const result = await adapterExecute(query, {
      autoCommit: true,
      objectRows: false,
    });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rowsAffected).toStrictEqual(1);
    expect(result.objRows[0].id).toBeGreaterThan(0);
    lastInsertId = result.objRows[0].id;
  });

  it('should insert record with returning and object rows', async () => {
    connection = await adapter.connect(clientConfig);
    const givenName = 'X' + Math.floor(Math.random() * 1000000);
    const familyName = 'X' + Math.floor(Math.random() * 1000000);
    const query = Insert('customers', {
      given_name: givenName,
      family_name: familyName,
    }).returning('id');
    const result = await adapterExecute(query, {
      autoCommit: true,
      objectRows: true,
    });
    expect(result.rowsAffected).toStrictEqual(1);
    // The emulated RETURNING must answer in the shape the request asked
    // for, not in the driver's default one.
    expect(result.rowType).toStrictEqual('object');
    expect(Array.isArray(result.rows![0])).toStrictEqual(false);
    expect(result.objRows[0].id).toBeGreaterThan(0);
  });

  it('should execute script with parameters', async () => {
    connection = await adapter.connect(clientConfig);
    const givenName = 'X' + Math.floor(Math.random() * 1000000);
    const familyName = 'X' + Math.floor(Math.random() * 1000000);
    const query = Insert('customers', {
      given_name: Param('givenName'),
      family_name: Param('familyName'),
    }).returning('id', 'given_name', 'family_name');
    const result = await adapterExecute(query, {
      autoCommit: true,
      params: { givenName, familyName },
      showSql: true,
    });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rowsAffected).toStrictEqual(1);
    expect(result.objRows[0].id).toBeGreaterThan(0);
    expect(result.objRows[0].given_name).toStrictEqual(givenName);
    expect(result.objRows[0].family_name).toStrictEqual(familyName);
  });

  it('should execute raw script with parameters', async () => {
    connection = await adapter.connect(clientConfig);
    const givenName = 'X' + Math.floor(Math.random() * 1000000);
    const familyName = 'X' + Math.floor(Math.random() * 1000000);
    const result = await adapterExecute(
      `select * from customers where given_name = :givenName 
                          and (family_name = :familyName or family_name = :givenName)`,
      {
        autoCommit: true,
        params: { givenName, familyName },
      },
    );
    expect(result).toBeDefined();
  });

  it('should update record with returning', async () => {
    connection = await adapter.connect(clientConfig);
    const city = 'X' + Math.floor(Math.random() * 10000);
    const query = Update('customers', { city })
      .where({ id: lastInsertId })
      .returning('city');
    const result = await adapterExecute(query, {
      autoCommit: true,
      objectRows: false,
    });
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.rowsAffected).toStrictEqual(1);
    expect(result.objRows[0].city).toStrictEqual(city);
  });

  it('should commit a transaction', async () => {
    connection = await adapter.connect(clientConfig);
    let r = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
    );
    expect(r).toBeDefined();
    expect(r.rows).toBeDefined();
    expect(r.objRows[0].id).toStrictEqual(lastInsertId);
    const oldCity = r.objRows[0].city;

    await connection.startTransaction();

    const newCity = 'X' + Math.floor(Math.random() * 10000);
    await adapterExecute(
      Update('customers', { city: newCity }).where({ id: lastInsertId }),
      { autoCommit: false },
    );
    const result = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
      { autoCommit: false },
    );
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.objRows[0].id).toStrictEqual(lastInsertId);
    expect(result.objRows[0].city).toStrictEqual(newCity);
    expect(result.objRows[0].city).not.toStrictEqual(oldCity);
    await connection.commit();

    r = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
    );
    expect(r).toBeDefined();
    expect(r.rows).toBeDefined();
    expect(r.objRows[0].id).toStrictEqual(lastInsertId);
    expect(r.objRows[0].city).not.toStrictEqual(oldCity);
    expect(r.objRows[0].city).toStrictEqual(newCity);
  });

  it('should rollback a transaction', async () => {
    connection = await adapter.connect(clientConfig);
    let r = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
    );
    expect(r).toBeDefined();
    expect(r.objRows).toBeDefined();
    expect(r.objRows[0].id).toStrictEqual(lastInsertId);
    const oldCity = r.objRows[0].city;

    await connection.startTransaction();
    const city = 'X' + Math.floor(Math.random() * 10000);
    await adapterExecute(
      Update('customers', { city }).where({ id: lastInsertId }),
      { autoCommit: false },
    );
    const result = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
      { autoCommit: false },
    );
    expect(result).toBeDefined();
    expect(result.objRows).toBeDefined();
    expect(result.objRows[0].id).toStrictEqual(lastInsertId);
    expect(result.objRows[0].city).toStrictEqual(city);
    expect(result.objRows[0].city).not.toStrictEqual(oldCity);
    await connection.rollback();

    r = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
    );
    expect(r).toBeDefined();
    expect(r.rows).toBeDefined();
    expect(r.objRows[0].id).toStrictEqual(lastInsertId);
    expect(r.objRows[0].city).toStrictEqual(oldCity);
  });

  it('should start transaction when autoCommit is off', async () => {
    connection = await adapter.connect(clientConfig);
    let r = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
    );
    expect(r).toBeDefined();
    expect(r.rows).toBeDefined();
    expect(r.objRows[0].id).toStrictEqual(lastInsertId);
    const oldCity = r.objRows[0].city;

    const city = 'X' + Math.floor(Math.random() * 10000);
    await adapterExecute(
      Update('customers', { city }).where({ id: lastInsertId }),
      { autoCommit: false },
    );
    const result = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
      { autoCommit: false },
    );
    expect(result).toBeDefined();
    expect(result.rows).toBeDefined();
    expect(result.objRows[0].id).toStrictEqual(lastInsertId);
    expect(result.objRows[0].city).toStrictEqual(city);
    expect(result.objRows[0].city).not.toStrictEqual(oldCity);
    await connection.rollback();

    r = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
    );
    expect(r).toBeDefined();
    expect(r.rows).toBeDefined();
    expect(r.objRows[0].id).toStrictEqual(lastInsertId);
    expect(r.objRows[0].city).toStrictEqual(oldCity);
  });

  it('should commit a transaction when autoCommit is on', async () => {
    connection = await adapter.connect(clientConfig);
    let r = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
    );
    expect(r).toBeDefined();
    expect(r.objRows).toBeDefined();
    expect(r.objRows[0].id).toStrictEqual(lastInsertId);
    const oldCity = r.objRows[0].city;
    const newCity = 'X' + Math.floor(Math.random() * 10000);
    await adapterExecute(
      Update('customers', { city: newCity }).where({ id: lastInsertId }),
      { autoCommit: true },
    );
    const result = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
    );
    expect(result).toBeDefined();
    expect(result.objRows).toBeDefined();
    expect(result.objRows[0].id).toStrictEqual(lastInsertId);
    expect(result.objRows[0].city).toStrictEqual(newCity);
    expect(result.objRows[0].city).not.toStrictEqual(oldCity);
    await connection.rollback();

    r = await adapterExecute(
      Select().from('customers').where({ id: lastInsertId }),
    );
    expect(r).toBeDefined();
    expect(r.objRows).toBeDefined();
    expect(r.objRows[0].id).toStrictEqual(lastInsertId);
    expect(r.objRows[0].city).not.toStrictEqual(oldCity);
    expect(r.objRows[0].city).toStrictEqual(newCity);
  });

  it('should expose the driver connection until it is closed', async () => {
    connection = await adapter.connect(clientConfig);
    const driverConnection = connection.driverConnection;
    expect(driverConnection).toBeDefined();
    expect(connection.driverConnection).toBe(driverConnection);
    await connection.close();
    expect(connection.driverConnection).toBeUndefined();
  });

  it('should call startTransaction() more than one', async () => {
    connection = await adapter.connect(clientConfig);
    await connection.startTransaction();
    await connection.startTransaction();
  });

  it('should call commit() more than one', async () => {
    connection = await adapter.connect(clientConfig);
    await connection.startTransaction();
    await connection.commit();
    await connection.commit();
  });

  it('should call rollback() more than one', async () => {
    connection = await adapter.connect(clientConfig);
    await connection.startTransaction();
    await connection.rollback();
    await connection.rollback();
  });
}

/**
 * Builds the `INSERT` statements that load the test data, one entry per table
 * in {@link testDataTables} order, generated with `@sqb/builder` for the
 * given dialect. The dialect's serializer extension must be registered (an
 * SQB adapter registers its own when imported).
 *
 * @param opts - `dialect` is the `@sqb/builder` dialect to generate SQL for,
 *   `schema` an optional schema to qualify table names with, and `tables` the
 *   tables to include, all of them by default.
 */
export function getInsertSQLsForTestData(opts: {
  dialect: string;
  schema?: string;
  tables?: readonly TestDataTable[];
}): { table: TestData; scripts: string[] }[] {
  const tables = opts.tables
    ? testDataTables.filter(t => opts.tables!.includes(t))
    : testDataTables;
  return tables.map(name => {
    const table = getTestData(name);
    return {
      table,
      scripts: table.rows.map(
        row =>
          Insert(
            (opts.schema ? opts.schema + '.' : '') + table.name,
            row,
          ).generate({ dialect: opts.dialect }).sql,
      ),
    };
  });
}

/** A test data table: its name, field descriptions and rows. */
export interface TestData {
  name: string;
  fields: { fieldName: string; dataType: string; jsType: string }[];
  rows: Record<string, any>[];
}

/** Reads one table of the test data shipped with this package. */
export function getTestData(table: TestDataTable): TestData {
  const file = fileURLToPath(new URL(`./data/${table}.json`, import.meta.url));
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * Renders a value as an SQL literal, for test scripts that inline values:
 * `null`, a quoted and backslash-escaped string, or the value as text.
 */
export function stringifyValueForSQL(v: any): string {
  if (v == null) return 'null';
  if (typeof v === 'string')
    return "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  return '' + v;
}
