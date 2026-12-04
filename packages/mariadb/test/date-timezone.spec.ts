import '../src/index.js';
import { Insert, Param } from '@sqb/builder';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { createTestSchema } from './_support/create-db.js';

/*
 * A `Date` written into a `TIMESTAMP` column used to land in the wrong moment
 * whenever the server session's `time_zone` was not the process's zone, which
 * is the usual setup. Both paths were wrong the same way - the dialect's
 * literal and the driver's own formatting of a bound parameter both write a
 * bare wall time - so the value read back through the driver still matched the
 * `Date` that went in, and only something comparing by instant could see it.
 * These assert the stored instant, not the round trip.
 *
 * The zone is pinned here rather than taken from the environment, because the
 * bug is invisible when the process runs in UTC - which is what CI does, so a
 * suite that trusted `TZ` would have reported this as passing.
 */
describe('mariadb:dates and the session time zone', () => {
  const database = process.env.MARIADB_DATABASE || 'sqb_test';
  const tz = 'Europe/Berlin'; /* +02:00 on the date below, +01:00 in winter */
  const d = new Date('2026-07-15T09:05:22Z');
  let savedTz: string | undefined;

  const clientConfig = () => {
    const env = process.env;
    return {
      dialect: 'mariadb' as const,
      host: env.MARIADB_HOST,
      /* 3307, matching packages/mariadb/docker-compose.yml - the driver's
         own 3306 would hit the mysql container instead. */
      port: env.MARIADB_PORT ? parseInt(env.MARIADB_PORT, 10) : 3307,
      database,
      user: env.MARIADB_USER || 'root',
      password: env.MARIADB_PASSWORD,
    };
  };

  before(async () => {
    savedTz = process.env.TZ;
    process.env.TZ = tz;
    /* The offset has to differ from the session's, or there is nothing to
       catch - and the session is set to UTC in each test below. */
    expect(d.getTimezoneOffset()).toStrictEqual(-120);
    await createTestSchema(database);
  }).timeout(30000);

  after(() => {
    if (savedTz === undefined) delete process.env.TZ;
    else process.env.TZ = savedTz;
  });

  async function storedEpoch(
    client: SqbClient,
    how: 'inline' | 'bound',
  ): Promise<{ epoch: number; dt: string; d: string }> {
    return client.acquire(async conn => {
      await conn.execute('drop table if exists dates_tz');
      await conn.execute(`create table dates_tz (
        tsc timestamp null, dt datetime null, d date null)`);
      if (how === 'inline')
        await conn.execute(Insert('dates_tz', { tsc: d, dt: d, d }));
      else
        await conn.execute(
          Insert('dates_tz', {
            tsc: Param('p'),
            dt: Param('p'),
            d: Param('p'),
          }),
          { params: { p: d } },
        );
      const r = await conn.execute(
        `select unix_timestamp(tsc) epoch, cast(dt as char) dt,
                cast(d as char) d from dates_tz`,
        { objectRows: true },
      );
      await conn.execute('drop table dates_tz');
      return (r.rows as any[])[0];
    });
  }

  it('should store a Date at the instant it names', async () => {
    const client = new SqbClient(clientConfig());
    try {
      /* The session is not touched here: the adapter has already pointed it at
         the process's zone, and the companion test below shows what the same
         write does without that. */
      for (const how of ['inline', 'bound'] as const) {
        const row = await storedEpoch(client, how);
        expect(row.epoch).toStrictEqual(d.getTime() / 1000);
        /* A zone-less column keeps the wall time, which is what it is for. */
        expect(row.dt).toStrictEqual('2026-07-15 11:05:22');
        expect(row.d).toStrictEqual('2026-07-15');
      }
    } finally {
      await client.close(0);
    }
  });

  it('should leave the session alone when sessionTimeZone is false', async () => {
    const client = new SqbClient({
      ...clientConfig(),
      driverOptions: { sessionTimeZone: false },
    });
    try {
      /* Safe to set by hand only because the adapter has been told to keep
         its hands off the session. */
      await client.execute(`set time_zone='+00:00'`);
      /* The old behaviour, kept reachable for anyone whose stored data was
         written under it: the wall time is read in the session's zone, so the
         instant is the process's offset away from the one the Date names. */
      const row = await storedEpoch(client, 'inline');
      expect(row.epoch).toStrictEqual(d.getTime() / 1000 + 2 * 3600);
    } finally {
      await client.close(0);
    }
  });
});

/*
 * These use only `Date` values and an explicitly named `Param` because that is
 * all the zone question needs, not because a plain value would be a problem -
 * `strict-params.spec.ts` covers those.
 */
