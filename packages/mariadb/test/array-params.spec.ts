import '../src/index.js';
import {
  Delete,
  Eq,
  In,
  Insert,
  Ne,
  Param,
  Select,
  Update,
} from '@sqb/builder';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { createTestSchema } from './_support/create-db.js';

/*
 * A list operand is bound, element by element, and never written into the
 * SQL text (GHSA-3gqm-vr8f-497q). It used to be inlined, escaped only by
 * doubling the quote, and MariaDB reads a backslash inside a string literal
 * as an escape unless `NO_BACKSLASH_ESCAPES` is in `sql_mode` - which by
 * default it is not. So a value ending in a backslash closed its own
 * literal and the rest of it ran as SQL.
 *
 * `BREAKOUT` below is that value. Every assertion here is about it staying
 * data: it matches no row, and the row filter around it survives.
 */
const BREAKOUT = "zzz\\') or 1=1 -- ";

describe('mariadb:array parameters', () => {
  const database = process.env.MARIADB_DATABASE || 'sqb_test';
  let client: SqbClient;

  before(async () => {
    await createTestSchema(database);
    const env = process.env;
    client = new SqbClient({
      dialect: 'mariadb',
      host: env.MARIADB_HOST,
      /* 3307, matching packages/mariadb/docker-compose.yml - the driver's
         own 3306 would hit the mysql container instead. */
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
    await client.execute('drop table if exists array_p');
    await client.execute('create table array_p (a varchar(60), b int)');
    for (const v of ['one', 'two', 'three', 'four'])
      await client.execute(`insert into array_p (a, b) values ('${v}', 0)`);
  });

  it('should bind every element of a list, not inline it', () => {
    const r = Select()
      .from('t')
      .where(In('a', ['one', BREAKOUT]))
      .generate({ dialect: 'mariadb', strictParams: true });
    expect(r.sql).toEqual('select * from t where a in (:P_1_1,:P_1_2)');
    expect(r.params).toEqual({ P_1_1: 'one', P_1_2: BREAKOUT });
  });

  it('should take the next free name when the caller owns one', () => {
    const r = Select()
      .from('t')
      .where(In('a', Param('names')))
      .generate({
        dialect: 'mariadb',
        params: { names: ['one', 'two'], names_1: 'taken' },
      });
    expect(r.sql).toEqual('select * from t where a in (:names_2,:names_3)');
    /* `names_1` is the caller's and no placeholder refers to it, so it is not
       among the binds - only the two the expansion wrote. */
    expect(r.params).toEqual({ names_2: 'one', names_3: 'two' });
  });

  it('should match only the listed rows in a select', async () => {
    const r = await client.execute(
      Select('a')
        .from('array_p')
        .where(In('a', ['one', 'two'])),
    );
    expect(r.rows?.length).toEqual(2);
  });

  it('should treat a break-out value in a select as data', async () => {
    const r = await client.execute(
      Select('a')
        .from('array_p')
        .where(In('a', ['one', BREAKOUT])),
    );
    /* 1, not 4: the injected predicate never ran */
    expect(r.rows?.length).toEqual(1);
    expect((r.rows?.[0] as any).a).toEqual('one');
  });

  it('should treat a break-out value in a delete as data', async () => {
    await client.execute(
      Delete('array_p').where(In('a', ['nosuchvalue', BREAKOUT])),
    );
    const left = await client.execute('select count(*) c from array_p');
    /* 4, not 0: the table kept every row, since neither value is in it */
    expect((left.rows?.[0] as any).c).toEqual(4);
  });

  it('should rewrite Eq against a list parameter into a bound IN', async () => {
    const r = await client.execute(
      Select('a')
        .from('array_p')
        .where(Eq('a', Param('names'))),
      { params: { names: ['one', BREAKOUT] } },
    );
    expect(r.rows?.length).toEqual(1);
  });

  it('should rewrite Ne against a list parameter into a bound NOT IN', async () => {
    const r = await client.execute(
      Select('a')
        .from('array_p')
        .where(Ne('a', Param('names'))),
      { params: { names: ['one', BREAKOUT] } },
    );
    /* every row but `one`; the break-out value matches nothing */
    expect(r.rows?.length).toEqual(3);
  });

  it('should write null for an element that is undefined', () => {
    const r = Select()
      .from('t')
      .where(In('a', [1, undefined]))
      .generate({ dialect: 'mariadb', strictParams: true });
    expect(r.sql).toEqual('select * from t where a in (:P_1_1,:P_1_2)');
    /* a driver rejects `undefined`, and the inlined form wrote `null` */
    expect(r.params).toEqual({ P_1_1: 1, P_1_2: null });
  });

  it('should bind a date element through the driver', async () => {
    await client.execute('drop table if exists array_d');
    await client.execute('create table array_d (d datetime)');
    await client.execute(
      "insert into array_d (d) values ('2026-03-04 05:06:07')",
    );
    const r = await client.execute(
      Select('d')
        .from('array_d')
        .where(
          In('d', [
            new Date('2026-03-04T05:06:07'),
            new Date('2020-01-01T00:00:00'),
          ]),
        ),
    );
    expect(r.rows?.length).toEqual(1);
    await client.execute('drop table if exists array_d');
  });

  it("should expand a list in an update's where clause", async () => {
    /* This used to emit `in :names`, which the server rejects: the expansion
       was gated on the query type and only SELECT and DELETE passed. */
    const r = Update('array_p', { b: 9 })
      .where(In('a', Param('names')))
      .generate({ dialect: 'mariadb', params: { names: ['one', 'two'] } });
    expect(r.sql).toStrictEqual(
      'update array_p set b = 9 where a in (:names_1,:names_2)',
    );

    await client.execute(
      Update('array_p', { b: 9 }).where(In('a', ['one', 'two'])),
    );
    const hit = await client.execute(
      'select count(*) c from array_p where b = 9',
    );
    expect((hit.rows?.[0] as any).c).toEqual(2);
  });

  it('should treat a break-out value in an update as data', async () => {
    await client.execute(
      Update('array_p', { b: 7 }).where(In('a', ['nosuchvalue', BREAKOUT])),
    );
    const hit = await client.execute(
      'select count(*) c from array_p where b = 7',
    );
    /* 0, not 4: neither value is in the table and the filter held. */
    expect((hit.rows?.[0] as any).c).toEqual(0);
  });
  /*
   * `_serializeParameter` sees every parameter, an operand and a value alike,
   * so the expansion keys off `ctx.inComparisonOperand` - "this list is being
   * compared against". An array *value*, an array or JSON column write, has
   * no business being expanded and must stay bound whole. These two pin that;
   * without the distinction an insert emitted `values ((:P_1_1,:P_1_2))`.
   */
  it('should leave an array value in an insert bound whole', () => {
    const r = Insert('t', { a: ['x', 'y'] }).generate({
      dialect: 'mariadb',
      strictParams: true,
    });
    expect(r.sql).toEqual('insert into t (a) values (:P_1)');
    expect(r.params).toEqual({ P_1: ['x', 'y'] });
  });

  it('should leave an array value in an update bound whole', () => {
    const r = Update('t', { a: ['x', 'y'] }).generate({
      dialect: 'mariadb',
      strictParams: true,
    });
    expect(r.sql).toEqual('update t set a = :P_1');
    expect(r.params).toEqual({ P_1: ['x', 'y'] });
  });

  it('should leave an empty list exactly as it was', () => {
    const r = Select()
      .from('t')
      .where(In('a', Param('names')))
      .generate({ dialect: 'mariadb', params: { names: [] } });
    /* `()` - rejected by the server, as it was before the fix. An empty list
       holds no value to inject, so this keeps its old behaviour. */
    expect(r.sql).toEqual('select * from t where a in ()');
  });
});
