import '@sqb/mysql';
import { SqbClient, type SqbConnection } from '@sqb/connect';
import { expect } from 'expect';

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/* mysql2 tells a lost connection only to queries that have a callback, and a
   cursor's query has none, so the adapter has to end it. */
describe('mysql:cursor on a lost connection', () => {
  const env = process.env;
  const config = {
    dialect: 'mysql',
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT ? parseInt(env.MYSQL_PORT, 10) : undefined,
    user: env.MYSQL_USER || 'root',
    password: env.MYSQL_PASSWORD,
  };
  let client: SqbClient;
  let admin: SqbClient;
  let connection: SqbConnection;

  beforeEach(async () => {
    client = new SqbClient(config);
    admin = new SqbClient(config);
    connection = await client.acquire();
  });

  afterEach(async () => {
    connection.release();
    await client.close(0);
    await admin.close(0);
  });

  const core = () => connection.getDriverConnection<any>().connection;
  const kill = () => admin.execute(`kill ${connection.sessionId}`);

  it('should reject a query that has sent nothing yet', async () => {
    const query = expect(
      connection.execute('select sleep(20)', { cursor: true }),
    ).rejects.toThrow('Connection lost');
    await delay(100);
    await kill();
    await query;
  });

  it('should reject a query on a connection already lost', async () => {
    await kill();
    while (!core().stream.destroyed) await delay(10);
    await expect(
      connection.execute('select 1', { cursor: true }),
    ).rejects.toThrow('Connection lost');
  });

  it('should reject a pending read when the client is closed', async () => {
    const { cursor } = await connection.execute(
      `select repeat('x', 100000) a union all select sleep(20)`,
      { cursor: true, fetchRows: 1 },
    );
    await cursor!.next();
    const reading = expect(cursor!.next()).rejects.toThrow('Connection closed');
    await client.close(0);
    await reading;
  });

  it('should still return every row of a result that has arrived', async () => {
    const { cursor } = await connection.execute(
      'select 1 a union all select 2 union all select 3',
      { cursor: true },
    );
    await delay(100);
    await kill();
    while (!core().stream.destroyed) await delay(10);
    const rows: any[] = [];
    let row: any;
    while ((row = await cursor!.next())) rows.push(row.a);
    expect(rows).toStrictEqual([1, 2, 3]);
  });

  it('should leave no listener on the connection', async () => {
    const count = () => [
      core().listenerCount('error'),
      core().stream.listenerCount('close'),
    ];
    const before = count();
    for (const sql of ['select 1 a union all select 2', 'select 1']) {
      const read = await connection.execute(sql, { cursor: true });
      while (await read.cursor!.next());
      const closed = await connection.execute(sql, { cursor: true });
      await closed.cursor!.close();
    }
    await expect(
      connection.execute('invalid sql', { cursor: true }),
    ).rejects.toThrow();
    await connection.execute('select 1');
    expect(count()).toStrictEqual(before);
  });
});
