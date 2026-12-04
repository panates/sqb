import '../src/index.js';
import { Insert, Param } from '@sqb/builder';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { createTestSchema } from './_support/create-db.js';

/*
 * A `Date` written inline (as a literal) and the same `Date` written as a
 * bound parameter used to land in two different instants in a `timestamptz`
 * column: the literal carried no offset, so PostgreSQL resolved it against
 * the session's `TimeZone`, while the bound value went through the driver with
 * the process's offset on it.
 *
 * The zone is pinned here rather than taken from the environment, because the
 * two agree by accident whenever the process runs in UTC - which is what CI
 * does, so a suite that trusted `TZ` would have reported this as passing.
 */
describe('postgres:dates and the session time zone', () => {
  const schema = 'test_sqb_postgres_tz';
  const tz = 'Europe/Istanbul'; /* +03, and no DST to pick a date around */
  let client: SqbClient;
  let savedTz: string | undefined;

  before(async () => {
    savedTz = process.env.TZ;
    process.env.TZ = tz;
    await createTestSchema(schema);
    const env = process.env;
    client = new SqbClient({
      dialect: 'postgres',
      host: env.PGHOST,
      port: parseInt(env.PGPORT || '0', 10) || undefined,
      database: env.PGDATABASE,
      user: env.PGUSER,
      password: env.PGPASSWORD,
      schema,
    });
  }).timeout(30000);

  after(async () => {
    await client?.close(0);
    if (savedTz === undefined) delete process.env.TZ;
    else process.env.TZ = savedTz;
  });

  it('should store a Date at the same instant inline and bound', async () => {
    const d = new Date('2026-12-04T11:05:22Z');
    /* The bug needs a process zone the session does not share. */
    expect(d.getTimezoneOffset()).toStrictEqual(-180);

    await client.acquire(async conn => {
      await conn.execute(`set TimeZone='UTC'`);
      await conn.execute('drop table if exists dates_tz');
      await conn.execute(
        'create table dates_tz (tag varchar(10), tstz timestamptz, ts timestamp, d date)',
      );
      await conn.execute(
        Insert('dates_tz', { tag: 'inline', tstz: d, ts: d, d }),
      );
      await conn.execute(
        Insert('dates_tz', {
          tag: 'bound',
          tstz: Param('p'),
          ts: Param('p'),
          d: Param('p'),
        }),
        { params: { p: d } },
      );

      const r = await conn.execute(
        `select tag, tstz::text as tstz, ts::text as ts, d::text as d
           from dates_tz order by tag`,
        { objectRows: true },
      );
      const rows = r.rows as any[];
      const bound = rows.find(x => x.tag === 'bound');
      const inline = rows.find(x => x.tag === 'inline');

      /* The instant, not the wall clock: 11:05Z, not the 14:05 the process
         reads off the same Date. */
      expect(inline.tstz).toStrictEqual('2026-12-04 11:05:22+00');
      /* A zone-less column keeps the wall time, which is what it is for. */
      expect(inline.ts).toStrictEqual('2026-12-04 14:05:22');
      expect(inline.d).toStrictEqual('2026-12-04');
      /* And the two paths no longer disagree. */
      expect(bound).toStrictEqual(inline && { ...inline, tag: 'bound' });

      await conn.execute('drop table dates_tz');
    });
  });
});
