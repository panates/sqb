import '../src/index.js';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';

/*
 * SQLite has no date type of its own and stores a date column's value as
 * text, so this driver used to hand that text straight back while every other
 * adapter returned a `Date`. These assert the common rule: the column reads as
 * a `Date`, in both row shapes and through a cursor, and a wall time written
 * and read back is unchanged.
 *
 * Written against the local zone on purpose - run the suite under a non-UTC
 * `TZ` when touching this.
 */
describe('sqlite:date columns', () => {
  let client: SqbClient;

  before(async () => {
    client = new SqbClient({
      driver: 'sqlite',
      database: ':memory:dates',
    });
    await client.execute('drop table if exists dates_t');
    await client.execute(`create table dates_t (
      id integer primary key,
      d date,
      dt datetime,
      ts timestamp,
      tstz timestamptz,
      txt text,
      num date
    )`);
    await client.execute(`insert into dates_t
      (id, d, dt, ts, tstz, txt, num) values
      (1, '2026-03-11', '2026-03-11 10:33:45', '2026-03-11 10:33:45.400',
       '2026-03-11T10:33:45+03:00', '2026-03-11 10:33:45', 1773218025)`);
  });

  after(() => client?.close(0));

  const local = (
    y: number,
    m: number,
    d: number,
    h = 0,
    n = 0,
    s = 0,
    ms = 0,
  ) => new Date(y, m - 1, d, h, n, s, ms);

  it('should report a date column as a Date', async () => {
    const r = await client.execute('select * from dates_t', {
      objectRows: true,
    });
    const declared = (name: string) => {
      const f = r.fields!.get(name);
      return { dataType: f.dataType, jsType: f.jsType };
    };
    expect(declared('d')).toStrictEqual({ dataType: 'DATE', jsType: 'Date' });
    expect(declared('dt')).toStrictEqual({
      dataType: 'TIMESTAMP',
      jsType: 'Date',
    });
    expect(declared('ts')).toStrictEqual({
      dataType: 'TIMESTAMP',
      jsType: 'Date',
    });
    expect(declared('tstz')).toStrictEqual({
      dataType: 'TIMESTAMPTZ',
      jsType: 'Date',
    });
    /* Not a date type, so untouched. */
    expect(declared('txt').jsType).toStrictEqual('string');
  });

  it('should read a date-only column as local midnight', async () => {
    const r = await client.execute('select d from dates_t', {
      objectRows: true,
    });
    expect(r.rows![0].d).toStrictEqual(local(2026, 3, 11));
  });

  it('should read a zone-less timestamp as a local wall time, keeping milliseconds', async () => {
    const r = await client.execute('select dt, ts from dates_t', {
      objectRows: true,
    });
    expect(r.rows![0].dt).toStrictEqual(local(2026, 3, 11, 10, 33, 45));
    expect(r.rows![0].ts).toStrictEqual(local(2026, 3, 11, 10, 33, 45, 400));
  });

  it('should read a value with an offset as the instant it names', async () => {
    const r = await client.execute('select tstz from dates_t', {
      objectRows: true,
    });
    expect(r.rows![0].tstz.getTime()).toStrictEqual(
      Date.UTC(2026, 2, 11, 7, 33, 45),
    );
  });

  it('should leave a text column and a numeric date value alone', async () => {
    const r = await client.execute('select txt, num from dates_t', {
      objectRows: true,
    });
    /* Not declared as a date, so not touched. */
    expect(r.rows![0].txt).toStrictEqual('2026-03-11 10:33:45');
    /* A number says nothing about unix epoch vs julian day, so not touched. */
    expect(r.rows![0].num).toStrictEqual(1773218025);
  });

  it('should read dates in array rows as well', async () => {
    const r = await client.execute('select d, ts from dates_t', {
      objectRows: false,
    });
    expect(r.rows![0][0]).toStrictEqual(local(2026, 3, 11));
    expect(r.rows![0][1]).toStrictEqual(local(2026, 3, 11, 10, 33, 45, 400));
  });

  it('should read dates through a cursor', async () => {
    const cursor = await client.execute('select ts from dates_t', {
      cursor: true,
      objectRows: true,
    });
    try {
      const row = await cursor.cursor!.next();
      expect(row!.ts).toStrictEqual(local(2026, 3, 11, 10, 33, 45, 400));
    } finally {
      await cursor.cursor!.close();
    }
  });

  it('should round-trip a wall time unchanged', async () => {
    const value = local(2026, 7, 4, 23, 59, 59, 250);
    await client.execute('delete from dates_t where id = 2');
    await client.execute('insert into dates_t (id, ts) values (2, :ts)', {
      params: { ts: value },
    });
    const r = await client.execute('select ts from dates_t where id = 2', {
      objectRows: true,
    });
    expect(r.rows![0].ts).toStrictEqual(value);
  });
});
