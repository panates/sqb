import { type ClientConfiguration, type Cursor, SqbClient } from '@sqb/connect';
import { expect } from 'expect';

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function waitUntil(what: string, check: () => boolean) {
  const deadline = Date.now() + 10000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timed out: ${what}`);
    await delay(10);
  }
}

export interface ConnectionLossTestOptions {
  config: ClientConfiguration;
  /** A query that returns the session id, as `killSql` needs it. */
  sessionIdSql: string;
  /** The statement that ends the given session. */
  killSql: (sessionId: any) => string;
  /** A query that touches no table. */
  pingSql: string;
  /** Whether the driver has noticed that the connection is gone. */
  isLost: (driverConnection: any) => boolean;
  /** A query that is still sending rows long after its first one arrived. */
  longSql: string;
  /** Makes the server close the session by itself after a second of idling. */
  idleTimeoutSql?: string;
}

/**
 * Registers the tests that end connections of a pool from the server's side,
 * as a database restart does. Each server adapter calls it in a
 * `describe()` block of its own.
 */
export function initConnectionLossTests(options: ConnectionLossTestOptions) {
  const { config, sessionIdSql, killSql, pingSql, isLost, longSql } = options;
  let client: SqbClient;
  let admin: SqbClient;

  beforeEach(() => {
    client = new SqbClient({ ...config, pool: { max: 5 } });
    admin = new SqbClient({ ...config, pool: { max: 1 } });
  });

  afterEach(async () => {
    await client.close(0);
    await admin.close(0);
  });

  /** Opens `count` connections and leaves them idle in the pool. */
  async function openIdle(count: number, setupSql?: string) {
    const connections = await Promise.all(
      Array.from({ length: count }, () => client.acquire()),
    );
    const out: { id: any; driver: any }[] = [];
    for (const connection of connections) {
      const r = await connection.execute(sessionIdSql, { objectRows: false });
      if (setupSql) await connection.execute(setupSql);
      out.push({
        id: r.rows![0][0],
        driver: connection.getDriverConnection(),
      });
    }
    connections.forEach(connection => connection.release());
    await waitUntil('release', () => client.pool.available === count);
    return out;
  }

  it('should keep using a healthy connection', async () => {
    const [{ driver }] = await openIdle(1);
    let destroyed = 0;
    client.pool.on('destroy', () => destroyed++);
    for (let i = 0; i < 5; i++) {
      const connection = await client.acquire();
      expect(connection.getDriverConnection()).toBe(driver);
      await connection.execute(pingSql);
      connection.release();
      await waitUntil('release', () => client.pool.available === 1);
    }
    expect(destroyed).toStrictEqual(0);
    expect(client.pool.size).toStrictEqual(1);
  });

  it('should not hand out connections the server has ended', async () => {
    const idle = await openIdle(3);
    for (const { id } of idle) await admin.execute(killSql(id));
    await waitUntil('loss', () => idle.every(x => isLost(x.driver)));
    for (let i = 0; i < 5; i++) await client.execute(pingSql);
    const connection = await client.acquire();
    expect(idle.map(x => x.driver)).not.toContain(
      connection.getDriverConnection(),
    );
    connection.release();
  });

  async function readAll(cursor: Cursor) {
    while (await cursor.next());
  }

  async function expectPoolWorks() {
    await waitUntil('release', () => client.pool.acquired === 0);
    await client.execute(pingSql);
  }

  it('should reject a cursor read when the connection is lost', async () => {
    const connection = await client.acquire();
    const r = await connection.execute(sessionIdSql, { objectRows: false });
    const { cursor } = await connection.execute(longSql, {
      cursor: true,
      fetchRows: 1,
    });
    expect(await cursor!.next()).toBeDefined();
    const reading = expect(readAll(cursor!)).rejects.toThrow();
    await admin.execute(killSql(r.rows![0][0]));
    await reading;
    /* The cursor is left open: releasing the connection closes it. */
    connection.release();
    await expectPoolWorks();
  });

  it('should reject when the connection is lost before the first cursor read', async () => {
    const [{ id }] = await openIdle(1);
    const { cursor } = await client.execute(longSql, {
      cursor: true,
      fetchRows: 1,
    });
    await admin.execute(killSql(id));
    /* Time for the driver to notice, which not every driver does without a read. */
    await delay(200);
    await expect(readAll(cursor!)).rejects.toThrow();
    await cursor!.close();
    expect(cursor!.isClosed).toStrictEqual(true);
    await expectPoolWorks();
  });

  if (options.idleTimeoutSql) {
    it('should survive the server closing an idle connection', async () => {
      const [{ driver }] = await openIdle(1, options.idleTimeoutSql);
      await waitUntil('loss', () => isLost(driver));
      await client.execute(pingSql);
    });
  }
}
