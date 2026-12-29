import { SerializerRegistry, sql } from '@sqb/builder';
import { expect } from 'expect';
import { PostgresSerializer } from '../src/postgres-serializer.js';

describe('postgres-dialect:PostgresSerializer', () => {
  const postgresSerializer = new PostgresSerializer();
  before(() => SerializerRegistry.register(postgresSerializer));
  after(() => SerializerRegistry.unRegister(postgresSerializer));

  it('should replace "= null" to "is null": test1', () => {
    const query = sql.Select().from('table1').where({ ID: null });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 where ID is null');
  });

  it('should replace "= null" to "is null": test2', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ ID: sql.Param('cid') });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 where ID is null');
  });

  it('should replace "= null" to "is null": test3', () => {
    const query = sql.Select().from('table1').where(sql.Eq('ID', null));
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 where ID is null');
  });

  it('should replace "!= null" to "is not null": test1', () => {
    const query = sql.Select().from('table1').where({ 'ID !=': null });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID is not null',
    );
  });

  it('should replace "!= null" to "is not null": test2', () => {
    const query = sql.Select().from('table1').where({ 'ID !=': null });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID is not null',
    );
  });

  it('should drop the parameter of every null test, with strictParams', () => {
    const query = sql
      .Select('x')
      .from('t')
      .where(
        sql.Or(sql.IsNot('a', null), sql.Is('c', null)),
        sql.Gt('b', sql.Param('p0')),
      );
    const result = query.generate({
      dialect: 'postgres',
      params: { p0: 1 },
      strictParams: true,
    });
    expect(result.sql).toStrictEqual(
      'select x from t where (a is not null or c is null) and b > $1',
    );
    expect(result.params).toStrictEqual([1]);
  });

  it('should drop the parameter of every param bound to null', () => {
    const query = sql
      .Select('x')
      .from('t')
      .where(
        sql.Eq('a', sql.Param('a')),
        sql.Eq('c', sql.Param('c')),
        sql.Gt('b', sql.Param('b')),
      );
    const result = query.generate({
      dialect: 'postgres',
      params: { a: null, c: null, b: 1 },
    });
    expect(result.sql).toStrictEqual(
      'select x from t where a is null and c is null and b > $1',
    );
    expect(result.params).toStrictEqual([1]);
  });

  it('should serialize reserved word', () => {
    const query = sql.Select('comment').from('table1');
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select "comment" from table1');
  });

  it('should serialize newly added reserved words', () => {
    const query = sql.Select('array', 'binary', 'isnull').from('table1');
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      'select "array", "binary", "isnull" from table1',
    );
  });

  it('should serialize "limit"', () => {
    const query = sql.Select().from('table1').limit(10);
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 LIMIT 10');
  });

  it('should serialize "offset"', () => {
    const query = sql.Select().from('table1').offset(4);
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 OFFSET 4');
  });

  it('should serialize "limit" pretty print', () => {
    const query = sql.Select().from('table1').limit(10);
    const result = query.generate({
      dialect: 'postgres',
      prettyPrint: true,
    });
    expect(result.sql).toStrictEqual('select * from table1\nLIMIT 10');
  });

  it('should serialize "offset" pretty print', () => {
    const query = sql.Select().from('table1').offset(10);
    const result = query.generate({
      dialect: 'postgres',
      prettyPrint: true,
    });
    expect(result.sql).toStrictEqual('select * from table1\nOFFSET 10');
  });

  it('should serialize "limit/offset"', () => {
    const query = sql.Select().from('table1').offset(4).limit(10);
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 LIMIT 10 OFFSET 4');
  });

  it('should serialize "limit/offset" pretty print', () => {
    const query = sql.Select().from('table1').offset(4).limit(10);
    const result = query.generate({
      dialect: 'postgres',
      prettyPrint: true,
    });
    expect(result.sql).toStrictEqual('select * from table1\nLIMIT 10 OFFSET 4');
  });

  it('Should serialize params', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ ID: sql.Param('ID') });
    const result = query.generate({
      dialect: 'postgres',
      params: { ID: 5 },
    });
    expect(result.sql).toStrictEqual('select * from table1 where ID = $1');
    expect(result.params).toStrictEqual([5]);
  });

  it('Should change "= null" to "is null"', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ ID: sql.Raw('null') });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 where ID is null');
  });

  it('Should change "!= null" to "is not null"', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ID !=': sql.Raw('null') });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID is not null',
    );
  });

  it('Should compare array params using "in" operator', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ID in': sql.Param('id') })
      .values({ id: [1, 2, 3] });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 where ID = ANY($1)');
    expect(result.params).toStrictEqual([[1, 2, 3]]);
  });

  it('Should compare array params using "nin" operator', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ID !in': sql.Param('id') })
      .values({ id: [1, 2, 3] });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID != ALL($1)',
    );
    expect(result.params).toStrictEqual([[1, 2, 3]]);
  });

  it('Should compare array value using "in" operator', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ID in': [1, 2, 3] });
    const result = query.generate({
      dialect: 'postgres',
      params: { ID: 5 },
    });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID in (1,2,3)',
    );
  });

  it('Should serialize array params for "not in" operator', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ID !in': sql.Param('id') })
      .values({ id: [1, 2, 3] });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID != ALL($1)',
    );
    expect(result.params).toStrictEqual([[1, 2, 3]]);
  });

  it('Should serialize "match" operator', () => {
    const query = sql
      .Select()
      .from('table1')
      .where(sql.Match('search', sql.Param('text')));
    const result = query.generate({
      dialect: 'postgres',
      params: { text: 'abc' },
    });
    expect(result.sql).toStrictEqual(
      "select * from table1 where search @@ plainto_tsquery('simple', $1)",
    );
  });

  it('Should serialize "match" operator with custom config', () => {
    const query = sql
      .Select()
      .from('table1')
      .where(sql.Match('search', sql.Param('text'), 'english'));
    const result = query.generate({
      dialect: 'postgres',
      params: { text: 'abc' },
    });
    expect(result.sql).toStrictEqual(
      "select * from table1 where search @@ plainto_tsquery('english', $1)",
    );
  });

  it('Should throw a TypeError for "match" with an object as third argument', () => {
    const query = sql
      .Select()
      .from('table1')
      .where(sql.Match('search', sql.Param('text'), { table: 'x' }));
    expect(() =>
      query.generate({ dialect: 'postgres', params: { text: 'abc' } }),
    ).toThrow(TypeError);
    expect(() =>
      query.generate({ dialect: 'postgres', params: { text: 'abc' } }),
    ).toThrow(/text search configuration name/);
  });

  it('Should compare array using "not in" operator', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ID !in': [1, 2, 3] });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID not in (1,2,3)',
    );
  });

  it('Should serialize "ne" operator as !=', () => {
    const query = sql.Select().from('table1').where({ 'ID ne': 0 });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 where ID != 0');
  });

  it('Should compare if both expression and value is array', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ids[] in': sql.Param('ids') })
      .values({ ids: [1, 2, 3] });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('select * from table1 where ids && $1');
    expect(result.params).toStrictEqual([[1, 2, 3]]);
  });

  it('Should compare if expression is array and but value', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ids[] in': sql.Param('id') })
      .values({ id: 1 });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where $1 = ANY(ids)',
    );
    expect(result.params).toStrictEqual([1]);
  });

  it('Should compare "not in" with ALL if expression is array but value is not', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ids[] !in': sql.Param('id') })
      .values({ id: 1 });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where $1 != ALL(ids)',
    );
    expect(result.params).toStrictEqual([1]);
  });

  it('Should negate the overlap if both expression and value are arrays in "not in"', () => {
    const query = sql
      .Select()
      .from('table1')
      .where({ 'ids[] !in': sql.Param('ids') })
      .values({ ids: [1, 2, 3] });
    const result = query.generate({ dialect: 'postgres' });
    /* NOT binds looser than &&, so this is not (ids && $1). */
    expect(result.sql).toStrictEqual(
      'select * from table1 where not ids && $1',
    );
  });

  /*
   * Written against the local zone rather than a fixed `TZ`, because that is
   * the contract: the literal carries the process's own offset. The three
   * assertions together pin it without the test having to know which zone the
   * suite runs in - the shape, the clock fields the `Date` reads locally, and
   * the instant the whole literal names.
   */
  describe('date literals', () => {
    const literalOf = (value: any) =>
      /'([^']+)'/.exec(
        sql.Insert('table1', { t: value }).generate({ dialect: 'postgres' })
          .sql,
      )?.[1] as string;

    it("should write a Date with the process's UTC offset", () => {
      const d = new Date('2026-12-04T11:05:22Z');
      const text = literalOf(d);
      expect(text).toMatch(
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/,
      );
      const pad = (v: number) => String(v).padStart(2, '0');
      expect(text.slice(0, 19)).toStrictEqual(
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
          `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
      );
      /* The point of the offset: the literal names the instant, so a
         timestamptz column stores this moment whatever the session's zone. */
      expect(new Date(text.replace(' ', 'T')).getTime()).toStrictEqual(
        d.getTime(),
      );
    });

    it('should keep the milliseconds before the offset', () => {
      const d = new Date('2026-12-04T11:05:22.123Z');
      const text = literalOf(d);
      expect(text).toMatch(
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.123[+-]\d{2}:\d{2}$/,
      );
      expect(new Date(text.replace(' ', 'T')).getTime()).toStrictEqual(
        d.getTime(),
      );
    });

    it('should spell out midnight, which an offset cannot follow on its own', () => {
      /* Local midnight is the one case `dateToText` writes as a bare date. */
      const d = new Date(2026, 11, 4);
      const text = literalOf(d);
      expect(text).toMatch(/^2026-12-04 00:00:00[+-]\d{2}:\d{2}$/);
      expect(new Date(text.replace(' ', 'T')).getTime()).toStrictEqual(
        d.getTime(),
      );
    });

    it('should leave a Temporal value to the base serializer', () => {
      /* It carries the offset its own type means, and is recognised by its
         tag, so a duck-typed value exercises the same path. */
      const instant = {
        [Symbol.toStringTag]: 'Temporal.Instant',
        toString: () => '2026-12-04T11:05:22Z',
      };
      expect(literalOf(instant)).toStrictEqual('2026-12-04 11:05:22+00:00');
      const plain = {
        [Symbol.toStringTag]: 'Temporal.PlainDateTime',
        toString: () => '2026-12-04T11:05:22',
      };
      expect(literalOf(plain)).toStrictEqual('2026-12-04 11:05:22');
    });
  });

  it('Should serialize update returning query', () => {
    const query = sql.Update('table1', { id: 1 }).returning('id');
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual('update table1 set id = 1 returning id');
    expect(result.returningFields).toStrictEqual([
      { field: 'id', alias: undefined },
    ]);
  });

  it('should write a Buffer as a binary literal', () => {
    /* a `bytea`, the same whatever `standard_conforming_strings` is. */
    const query = sql.Insert('table1', { b: Buffer.from([0, 255, 39, 92]) });
    const result = query.generate({ dialect: 'postgres' });
    expect(result.sql).toStrictEqual(
      "insert into table1 (b) values (decode('00ff275c', 'hex'))",
    );
  });
});
