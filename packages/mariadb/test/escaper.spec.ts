import '../src/index.js';
import { Case, Eq, Insert, Like, Select } from '@sqb/builder';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { createTestSchema } from './_support/create-db.js';

/*
 * MariaDB reads a backslash inside a string literal as an escape character
 * unless `NO_BACKSLASH_ESCAPES` is in the session's `sql_mode`, which by
 * default it is not. Doubling the quote - all standard SQL asks for, and all
 * the base serializer used to do - is therefore not enough here: a value
 * ending in a backslash turns the first quote of the `''` pair into an
 * escaped quote, so the literal closes a character early and the rest of the
 * value is parsed as SQL (GHSA-3gqm-vr8f-497q).
 *
 * `@sqb/connect` binds a comparison value, so the escaper is not on the ORM's
 * usual path. It is reached by any literal the dialect writes: a value
 * serialized with `strictParams` off, or a string in a position
 * `strictParams` does not cover - a `Case` then-value, below.
 *
 * `PAYLOAD` is the value that used to break out: a trailing backslash, then a
 * predicate that matches every row. Every assertion here is about it staying
 * data.
 */
const PAYLOAD = "zzz\\' or 1=1 -- ";

describe('mariadb:string escaping', () => {
  const database = process.env.MARIADB_DATABASE || 'sqb_test';
  let client: SqbClient;

  before(async () => {
    await createTestSchema(database);
    const env = process.env;
    client = new SqbClient({
      dialect: 'mariadb',
      host: env.MARIADB_HOST,
      port: env.MARIADB_PORT ? parseInt(env.MARIADB_PORT, 10) : 3307,
      database,
      user: env.MARIADB_USER || 'root',
      password: env.MARIADB_PASSWORD,
    });
  });

  after(async () => {
    await client?.close();
  });

  beforeEach(async () => {
    await client.execute('drop table if exists esc_p');
    await client.execute('create table esc_p (a varchar(60))');
    for (const v of ['one', 'two', 'three', 'four'])
      await client.execute(`insert into esc_p (a) values ('${v}')`);
  });

  it('should double a backslash as well as the quote', () => {
    const r = Select().from('t').where(Eq('a', PAYLOAD)).generate({
      dialect: 'mariadb',
    });
    /* `\\` for the backslash, `''` for the quote: the literal closes at its
       own final quote and nothing in the value is parsed as SQL. */
    expect(r.sql).toStrictEqual(
      "select * from t where a = 'zzz\\\\'' or 1=1 -- '",
    );
  });

  it('should leave a string with no backslash exactly as before', () => {
    const r = Select()
      .from('t')
      .where(Eq('a', "O'Brien"))
      .generate({ dialect: 'mariadb' });
    expect(r.sql).toStrictEqual("select * from t where a = 'O''Brien'");
  });

  it('should treat a break-out literal in a where clause as data', async () => {
    /* Executed as generated text, because `@sqb/connect` would bind the
       comparison value and never reach the escaper. This is the direct
       `@sqb/builder` use the escaper has to hold for. */
    const { sql } = Select('a')
      .from('esc_p')
      .where(Eq('a', PAYLOAD))
      .generate({ dialect: 'mariadb' });
    const r = await client.execute(sql);
    /* 0, not 4: the injected predicate never ran. */
    expect(r.rows?.length).toEqual(0);
  });

  it('should treat a break-out literal in a Case as data', async () => {
    /* A then-value is a position `strictParams` does not bind, so this one
       reaches the escaper even through `@sqb/connect`. */
    const r = await client.execute(
      Select(Case().when(Eq('a', 'one')).then(PAYLOAD).as('x')).from('esc_p'),
    );
    expect(r.rows?.length).toEqual(4);
    const values = (r.rows as any[]).map(row => row.x).filter(Boolean);
    expect(values).toStrictEqual([PAYLOAD]);
  });

  it('should round-trip a backslash through the server', async () => {
    const r = await client.execute(
      Select(Case().when(Eq('a', 'one')).then('a\\b').as('x')).from('esc_p'),
    );
    const values = (r.rows as any[]).map(row => row.x).filter(Boolean);
    expect(values).toStrictEqual(['a\\b']);
  });

  it('should keep the literal closed under NO_BACKSLASH_ESCAPES', async () => {
    /* With that mode set the server takes a backslash literally, so the
       doubled one arrives as two and the value is altered - the caveat the
       escaper documents. What must hold either way is that the literal still
       closes where it should, so the payload cannot run. */
    const { sql } = Select('a')
      .from('esc_p')
      .where(Eq('a', PAYLOAD))
      .generate({ dialect: 'mariadb' });
    const conn = await client.acquire();
    /* The connection goes back to the pool afterwards, so the mode has to be
       put back - not just the connection handed over with it still set. */
    const before = (
      (await conn.execute('select @@sql_mode m', { objectRows: true }))
        .rows?.[0] as any
    ).m as string;
    try {
      await conn.execute(
        "set session sql_mode = concat(@@sql_mode, ',NO_BACKSLASH_ESCAPES')",
      );
      const r = await conn.execute(sql);
      expect(r.rows?.length).toEqual(0);
      /* And this is the cost, pinned so it cannot change unnoticed: in this
         mode the doubled backslash arrives as two, so a value carrying one
         round-trips altered. Bind rather than inline under this mode. */
      const back = await conn.execute(
        Select(Case().when(Eq('a', 'one')).then('a\\b').as('x')).from('esc_p'),
      );
      const values = (back.rows as any[]).map(row => row.x).filter(Boolean);
      expect(values).toStrictEqual(['a\\\\b']);
    } finally {
      /* Put the mode back before the connection returns to the pool. The
         value came from the server itself, so interpolating it is safe. */
      await conn.execute("set session sql_mode = '" + before + "'");
      await conn.close();
    }
  });

  it('should send an object value through the dialect escaper', () => {
    /* JSON.stringify emits backslashes by design. It cannot be broken out of
       - a JSON backslash run is always even, so one never lands against the
       closing quote - but it used to reach the server a backslash short. */
    const r = Select()
      .from('t')
      .where(Eq('a', { k: '\\' } as any))
      .generate({ dialect: 'mariadb' });
    expect(r.sql).toStrictEqual(
      'select * from t where a = \'{"k":"\\\\\\\\"}\'',
    );
  });

  it('should round-trip an object value through the server', async () => {
    /* The generate-only assertion above says the SQL is right; this says the
       server agrees. Without the reroute the backslash arrived halved. */
    await client.execute('drop table if exists esc_j');
    await client.execute('create table esc_j (v varchar(80))');
    await client.execute(Insert('esc_j', { v: { k: '\\', q: "it's" } as any }));
    const r = await client.execute('select v from esc_j', {
      objectRows: true,
    });
    expect((r.rows?.[0] as any).v).toStrictEqual('{"k":"\\\\","q":"it\'s"}');
    await client.execute('drop table esc_j');
  });

  it('should use a backslash as a LIKE escape character', async () => {
    /* `escape '\\'` used to reach the server as `escape '\\'` - one
       backslash, which opens an escape inside the literal and leaves it
       unterminated, so the statement was rejected outright. */
    await client.execute('drop table if exists esc_l');
    await client.execute('create table esc_l (a varchar(40))');
    await client.execute("insert into esc_l values ('100%'),('100x')");
    const q = Select('a')
      .from('esc_l')
      .where(Like('a', '100\\%', { escape: '\\' }));
    expect(q.generate({ dialect: 'mariadb' }).sql).toStrictEqual(
      "select a from esc_l where a like '100\\\\%' escape '\\\\'",
    );
    const r = await client.execute(q, { objectRows: true });
    /* The escaped `%` is a literal percent sign, so only the '100%' row
       matches - '100x' does not. */
    expect((r.rows as any[]).map(x => x.a)).toStrictEqual(['100%']);
    await client.execute('drop table esc_l');
  });
});
