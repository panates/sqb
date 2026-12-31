import {
  type Adapter,
  AdapterRegistry,
  type ClientConfiguration,
  SqbClient,
} from '@sqb/connect';
import { expect } from 'expect';

describe('connect:pool validation', () => {
  let opened: FakeConnection[];
  let hasIsAlive: boolean;
  let client: SqbClient;

  class FakeConnection {
    sessionId = opened.push(this);
    alive = true;
    tests = 0;
    closed = false;
    isAlive?: () => boolean = hasIsAlive ? () => this.alive : undefined;

    async test() {
      this.tests++;
    }

    async close() {
      this.closed = true;
    }

    async reset() {}
  }

  const adapter: Adapter = {
    driver: 'fake-pool-validation',
    dialect: 'fake-pool-validation',
    connect: async () => new FakeConnection() as unknown as Adapter.Connection,
  };

  function createClient(pool?: ClientConfiguration['pool']) {
    client = new SqbClient({ driver: adapter.driver, pool });
  }

  /** Acquires a connection, releases it and returns its session id. */
  async function use(): Promise<any> {
    const connection = await client.acquire();
    const id = connection.sessionId;
    await connection.close();
    while (client.pool.acquired)
      await new Promise(resolve => setImmediate(resolve));
    return id;
  }

  before(() => AdapterRegistry.register(adapter));
  after(() => AdapterRegistry.unRegister(adapter));

  beforeEach(() => {
    opened = [];
    hasIsAlive = true;
  });

  afterEach(() => client.close(0));

  it('should reuse an open connection without testing it', async () => {
    createClient();
    expect([await use(), await use(), await use()]).toStrictEqual([1, 1, 1]);
    expect(opened[0].tests).toStrictEqual(0);
  });

  it('should replace a connection that is not alive', async () => {
    createClient();
    await use();
    opened[0].alive = false;
    expect([await use(), await use()]).toStrictEqual([2, 2]);
    expect(opened[0].closed).toStrictEqual(true);
    expect(client.pool.size).toStrictEqual(1);
  });

  it('should replace it for requests waiting in the queue too', async () => {
    createClient({ max: 1, acquireTimeoutMillis: 1000 });
    const first = await client.acquire();
    const waiting = [client.acquire(), client.acquire()].map(async p => {
      const connection = await p;
      const id = connection.sessionId;
      await connection.close();
      return id;
    });
    opened[0].alive = false;
    await first.close();
    expect(await Promise.all(waiting)).toStrictEqual([2, 2]);
  });

  it('should test an open connection when "validation" is on', async () => {
    createClient({ validation: true });
    await use();
    await use();
    expect(opened).toHaveLength(1);
    expect(opened[0].tests).toStrictEqual(1);
  });

  it('should not test a connection that is not alive', async () => {
    createClient({ validation: true });
    await use();
    opened[0].alive = false;
    expect(await use()).toStrictEqual(2);
    expect(opened[0].tests).toStrictEqual(0);
  });

  it('should reuse the connection of an adapter without isAlive()', async () => {
    hasIsAlive = false;
    createClient();
    expect([await use(), await use()]).toStrictEqual([1, 1]);
  });

  it('should return the connection to the pool when a "close" listener fails', async () => {
    createClient({ max: 1, acquireTimeoutMillis: 1000 });
    const connection = await client.acquire();
    connection.on('close', () => Promise.reject(new Error('Any error')));
    await expect(connection.close()).rejects.toThrow('Any error');
    expect(await use()).toStrictEqual(1);
  });
});
