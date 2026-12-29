import {
  Eq,
  ILike,
  In,
  Insert,
  Ne,
  NotILike,
  NotIn,
  Param,
  Select,
  Sequence,
  SerializerRegistry,
  StringAgg,
  TableName,
  Update,
} from '@sqb/builder';
import { expect } from 'expect';
import { OracleSerializer } from '../src/oracle-serializer.js';

describe('oracle-dialect:OracleSerializer', () => {
  const oracleSerializer = new OracleSerializer();
  before(() => SerializerRegistry.register(oracleSerializer));
  after(() => SerializerRegistry.unRegister(oracleSerializer));

  describe('oracle-dialect:all versions', () => {
    it('should use dual when no table given', () => {
      const query = Select().from();
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual('select * from dual');
    });

    it('should serialize Oracle-specific reserved words', () => {
      const query = Select('level', 'rownum', 'sysdate').from('table1');
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        'select "level", "rownum", "sysdate" from table1',
      );
    });

    it('should replace "= null" to "is null": test1', () => {
      const query = Select().from().where({ ID: null });
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual('select * from dual where ID is null');
    });

    it('should replace "= null" to "is null": test2', () => {
      const query = Select()
        .from()
        .where({ ID: Param('cid') });
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual('select * from dual where ID is null');
    });

    it('should replace "= null" to "is null": test3', () => {
      const query = Select().from().where(Eq('ID', null));
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual('select * from dual where ID is null');
    });

    it('should replace "!= null" to "is not null": test1', () => {
      const query = Select().from().where({ 'ID !=': null });
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        'select * from dual where ID is not null',
      );
    });

    it('should replace "!= null" to "is not null": test2', () => {
      const query = Select().from().where({ 'ID !=': null });
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        'select * from dual where ID is not null',
      );
    });

    it('should serialize GenId"', () => {
      const query = Select(Sequence('test', true));
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual('select test.nextval from dual');
    });

    it('should accept a schema-qualified or quoted sequence name', () => {
      expect(
        Select(Sequence('app.seq_1$', true)).generate({ dialect: 'oracle' })
          .sql,
      ).toStrictEqual('select app.seq_1$.nextval from dual');
      expect(
        Select(Sequence('"My Seq"')).generate({ dialect: 'oracle' }).sql,
      ).toStrictEqual('select "My Seq".currval from dual');
    });

    it('should reject a sequence name that is not an identifier', () => {
      expect(() =>
        Select(
          Sequence('s1.nextval from dual; drop table t1; --', true),
        ).generate({ dialect: 'oracle' }),
      ).toThrow(TypeError);
      expect(() =>
        Select(Sequence('"a"" b"')).generate({ dialect: 'oracle' }),
      ).toThrow(TypeError);
    });

    it('should serialize date-time with "to_date()" function', () => {
      const query = Select()
        .from('table1')
        .where(Eq('dt', new Date(2017, 0, 1, 10, 30, 15)));
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        "select * from table1 where dt = to_date('2017-01-01 10:30:15', 'yyyy-mm-dd hh24:mi:ss')",
      );
    });

    it('should serialize date with "to_date()" function', () => {
      const query = Select()
        .from('table1')
        .where(Eq('dt', new Date(2017, 0, 1, 0, 0, 0)));
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        "select * from table1 where dt = to_date('2017-01-01', 'yyyy-mm-dd')",
      );
    });

    it('should serialize date-like string value with "to_date()" function', () => {
      const query = Select().from('table1').where(Eq('dt', '2017-01-01'));
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        "select * from table1 where dt = to_date('2017-01-01', 'yyyy-mm-dd')",
      );
    });

    it('should serialize a zone-less ISO date-time with "to_timestamp()"', () => {
      const query = Select()
        .from('table1')
        .where(Eq('dt', '2017-01-01T10:30:15'));
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        "select * from table1 where dt = to_timestamp('2017-01-01T10:30:15','yyyy-mm-dd\"T\"hh24:mi:ss')",
      );
    });

    it('should serialize string-agg function to listagg', () => {
      const query = Select(StringAgg('abc')).from('table1');
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        `select listagg(abc,',') within group (order by null) from table1`,
      );
    });

    it('should escape the listagg delimiter as a string literal', () => {
      const query = Select(StringAgg('abc', "x' or '1'='1")).from('table1');
      expect(query.generate({ dialect: 'oracle' }).sql).toStrictEqual(
        `select listagg(abc,'x'' or ''1''=''1') within group (order by null) from table1`,
      );
    });

    it('Should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(Eq('ID', Param('ID')));
      const result = query.generate({
        dialect: 'oracle',
        params: { ID: 5 },
      });
      expect(result.sql).toStrictEqual('select * from table1 where ID = :ID');
      expect(result.params).toStrictEqual({ ID: 5 });
    });

    it('Should serialize array parameter with "in" operator', () => {
      const query = Select()
        .from('table1')
        .where(Eq('ID', Param('ID')));
      const result = query.generate({
        dialect: 'oracle',
        params: { ID: [1, 2, 3] },
      });
      expect(result.sql).toStrictEqual(
        'select * from table1 where ID in (1,2,3)',
      );
      expect(result.params).not.toBeDefined();
    });

    it('should inline an array parameter in an UPDATE query', () => {
      // Oracle rejects an array bound to a non-PL/SQL statement with
      // ORA-01484, so the list has to be inlined here just as it is in a
      // SELECT - it regressed to a bound parameter in 5.0.5.
      const query = Update('table1', { x: 1 }).where(In('ID', Param('ID')));
      const result = query.generate({
        dialect: 'oracle',
        strictParams: true,
        params: { ID: [1, 2, 3] },
      });
      expect(result.sql).toStrictEqual(
        'update table1 set x = :P_1 where ID in (1,2,3)',
      );
      expect(result.params).toStrictEqual({ P_1: 1 });
    });

    it('should rewrite an array-valued "=" to "in" in an UPDATE query', () => {
      const query = Update('table1', { x: 1 }).where(Eq('ID', Param('ID')));
      const result = query.generate({
        dialect: 'oracle',
        strictParams: true,
        params: { ID: [1, 2, 3] },
      });
      expect(result.sql).toStrictEqual(
        'update table1 set x = :P_1 where ID in (1,2,3)',
      );
    });

    it('should rewrite an array-valued "!=" to "not in" in an UPDATE query', () => {
      const query = Update('table1', { x: 1 }).where(Ne('ID', Param('ID')));
      const result = query.generate({
        dialect: 'oracle',
        strictParams: true,
        params: { ID: [1, 2, 3] },
      });
      expect(result.sql).toStrictEqual(
        'update table1 set x = :P_1 where ID not in (1,2,3)',
      );
    });

    it('should inline an array parameter of a "not in" operator in an UPDATE query', () => {
      const query = Update('table1', { x: 1 }).where(NotIn('ID', Param('ID')));
      const result = query.generate({
        dialect: 'oracle',
        strictParams: true,
        params: { ID: [1, 2, 3] },
      });
      expect(result.sql).toStrictEqual(
        'update table1 set x = :P_1 where ID not in (1,2,3)',
      );
    });

    it('should rewrite an array literal turned into a strict param to "in"', () => {
      // Under strictParams the array never reaches the comparison as a Param,
      // so the rewrite has to look at the original right-hand operand too.
      const select = Select()
        .from('table1')
        .where(Eq('ID', [1, 2, 3]))
        .generate({ dialect: 'oracle', strictParams: true });
      expect(select.sql).toStrictEqual(
        'select * from table1 where ID in (1,2,3)',
      );

      const update = Update('table1', { x: 1 })
        .where(Eq('ID', [1, 2, 3]))
        .generate({ dialect: 'oracle', strictParams: true });
      expect(update.sql).toStrictEqual(
        'update table1 set x = :P_1 where ID in (1,2,3)',
      );
    });

    it('should not remove an inlined array from the given params object', () => {
      // `ctx.params` is the caller's own object, so deleting the entry made a
      // second generate() with the same options serialize as "is null".
      const params = { ID: [1, 2, 3] };
      const options = { dialect: 'oracle', params };
      const query = Select()
        .from('table1')
        .where(Eq('ID', Param('ID')));
      expect(query.generate(options).sql).toStrictEqual(
        'select * from table1 where ID in (1,2,3)',
      );
      expect(query.generate(options).sql).toStrictEqual(
        'select * from table1 where ID in (1,2,3)',
      );
      expect(params).toStrictEqual({ ID: [1, 2, 3] });
    });

    it('should pick the mask a Temporal value needs', () => {
      const temporal = (tag: string, iso: string) =>
        ({ [Symbol.toStringTag]: tag, toString: () => iso }) as any;
      const gen = (v: any) =>
        Select()
          .from('table1')
          .where(Eq('dt', v))
          .generate({ dialect: 'oracle' }).sql;
      // DATE holds neither an offset nor a fraction of a second, so a value
      // carrying either needs TO_TIMESTAMP or TO_TIMESTAMP_TZ.
      expect(gen(temporal('Temporal.PlainDate', '2026-03-11'))).toStrictEqual(
        "select * from table1 where dt = to_date('2026-03-11', 'yyyy-mm-dd')",
      );
      expect(
        gen(temporal('Temporal.PlainDateTime', '2026-03-11T10:33:45.25')),
      ).toStrictEqual(
        "select * from table1 where dt = to_timestamp('2026-03-11 10:33:45.250', 'yyyy-mm-dd hh24:mi:ss.ff3')",
      );
      expect(
        gen(temporal('Temporal.Instant', '2026-03-11T10:33:45.25Z')),
      ).toStrictEqual(
        "select * from table1 where dt = to_timestamp_tz('2026-03-11 10:33:45.250+00:00', 'yyyy-mm-dd hh24:mi:ss.ff3tzh:tzm')",
      );
      expect(
        gen(
          temporal(
            'Temporal.ZonedDateTime',
            '2026-03-11T10:33:45+03:00[Europe/Istanbul]',
          ),
        ),
      ).toStrictEqual(
        "select * from table1 where dt = to_timestamp_tz('2026-03-11 10:33:45+03:00', 'yyyy-mm-dd hh24:mi:sstzh:tzm')",
      );
    });

    it('should match the mask to what an ISO string carries', () => {
      const gen = (v: string) =>
        Select()
          .from('table1')
          .where(Eq('dt', v))
          .generate({ dialect: 'oracle' })
          .sql.replace('select * from table1 where dt = ', '');
      // A fraction fed to a mask that has none raises ORA-01858, and a value
      // with no offset must not be stamped with the session's zone, so it goes
      // to TO_TIMESTAMP rather than TO_TIMESTAMP_TZ.
      expect(gen('2015-03-22')).toStrictEqual(
        "to_date('2015-03-22', 'yyyy-mm-dd')",
      );
      expect(gen('2015-03-22T10:33:15')).toStrictEqual(
        `to_timestamp('2015-03-22T10:33:15','yyyy-mm-dd"T"hh24:mi:ss')`,
      );
      expect(gen('2015-03-22T10:33:15.250')).toStrictEqual(
        `to_timestamp('2015-03-22T10:33:15.250','yyyy-mm-dd"T"hh24:mi:ss.ff')`,
      );
      expect(gen('2015-03-22T10:33:15.250Z')).toStrictEqual(
        `to_timestamp_tz('2015-03-22T10:33:15.250Z','yyyy-mm-dd"T"hh24:mi:ss.fftzh:tzm')`,
      );
      expect(gen('2015-03-22T10:33:15.250+03:00')).toStrictEqual(
        `to_timestamp_tz('2015-03-22T10:33:15.250+03:00','yyyy-mm-dd"T"hh24:mi:ss.fftzh:tzm')`,
      );
    });

    it('should quote a string that only begins like a date', () => {
      // The pattern used to anchor its start alone, so such a value closed the
      // literal and carried its own SQL into the statement.
      const gen = (v: string) =>
        Select()
          .from('table1')
          .where(Eq('dt', v))
          .generate({ dialect: 'oracle' })
          .sql.replace('select * from table1 where dt = ', '');
      expect(gen("2015-03-22T' || (select user from dual) || '")).toStrictEqual(
        String.raw`'2015-03-22T'' || (select user from dual) || '''`,
      );
      expect(gen("2015-03-22T10:33:15Z' or '1'='1")).toStrictEqual(
        String.raw`'2015-03-22T10:33:15Z'' or ''1''=''1'`,
      );
    });

    it('should keep the milliseconds of a Date parameter', () => {
      // They used to be trimmed, which left `col >= <Date ...:00.500>` true
      // for a row holding ...:00.400.
      const query = Select()
        .from('table1')
        .where(Eq('dt', Param('d')));
      const result = query.generate({
        dialect: 'oracle',
        params: { d: new Date(2026, 2, 11, 10, 33, 45, 250) },
      });
      expect(result.sql).toStrictEqual(
        "select * from table1 where dt = to_timestamp(:d, 'yyyy-mm-dd hh24:mi:ss.ff3')",
      );
      expect(result.params).toStrictEqual({ d: '2026-03-11 10:33:45.250' });
    });

    it('should keep TO_DATE for a Date parameter at whole seconds', () => {
      // A DATE column holds no fraction, so this shape stays index-friendly.
      const result = Select()
        .from('table1')
        .where(Eq('dt', Param('d')))
        .generate({
          dialect: 'oracle',
          params: { d: new Date(2026, 2, 11, 10, 33, 45) },
        });
      expect(result.sql).toStrictEqual(
        "select * from table1 where dt = to_date(:d, 'yyyy-mm-dd hh24:mi:ss')",
      );
      expect(result.params).toStrictEqual({ d: '2026-03-11 10:33:45' });
    });

    it('should bind a Temporal parameter as text with its own constructor', () => {
      // A Temporal object cannot be bound at all - oracledb answers NJS-044.
      const temporal = (tag: string, iso: string) =>
        ({ [Symbol.toStringTag]: tag, toString: () => iso }) as any;
      const gen = (v: any) => {
        const r = Select()
          .from('table1')
          .where(Eq('dt', Param('p')))
          .generate({ dialect: 'oracle', params: { p: v } });
        return [
          r.sql.replace('select * from table1 where dt = ', ''),
          (r.params as any).p,
        ];
      };
      expect(gen(temporal('Temporal.PlainDate', '2026-03-11'))).toStrictEqual([
        "to_date(:p, 'yyyy-mm-dd')",
        '2026-03-11',
      ]);
      expect(
        gen(temporal('Temporal.PlainDateTime', '2026-03-11T10:33:45.25')),
      ).toStrictEqual([
        "to_timestamp(:p, 'yyyy-mm-dd hh24:mi:ss.ff3')",
        '2026-03-11 10:33:45.250',
      ]);
      expect(
        gen(temporal('Temporal.Instant', '2026-03-11T10:33:45.25Z')),
      ).toStrictEqual([
        "to_timestamp_tz(:p, 'yyyy-mm-dd hh24:mi:ss.ff3tzh:tzm')",
        '2026-03-11 10:33:45.250+00:00',
      ]);
    });

    it('should serialize index hint', () => {
      const query = Select().from(
        TableName({
          table: 'table1',
          alias: 't',
          optimizerHint: {
            hint: 'INDEX(:table IDX_ID)',
            dialect: ['oracle'],
          },
        }),
      );
      const result = query.generate({ dialect: 'oracle' });

      expect(result.sql).toStrictEqual(
        'select /*+ INDEX(t IDX_ID) */ * from table1 t',
      );
    });
  });

  describe('oracle-dialect:Oracle version < 12', () => {
    it('should serialize "limit"', () => {
      const query = Select().from('table1').limit(10);
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        'select * from (select * from table1) where rownum <= 10',
      );
    });

    it('should serialize "limit" pretty print', () => {
      const query = Select().from('table1').limit(10);
      const result = query.generate({
        dialect: 'oracle',
        prettyPrint: true,
      });
      expect(result.sql).toStrictEqual(
        'select * from (\n  select * from table1\n) where rownum <= 10',
      );
    });

    it('should serialize "offset"', () => {
      const query = Select().from('table1').offset(4);
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        'select * from (select /*+ first_rows(100) */ t.*, rownum row$number from (select * from table1) t) where row$number >= 5',
      );
    });

    it('should serialize "limit/offset"', () => {
      const query = Select().from('table1').offset(4).limit(10);
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        'select * from (select /*+ first_rows(10) */ t.*, rownum row$number ' +
          'from (select * from table1) t where rownum <= 14) where row$number >= 5',
      );
    });

    it('should serialize "limit/offset" pretty print', () => {
      const query = Select().from('table1').offset(4).limit(10);
      const result = query.generate({
        dialect: 'oracle',
        prettyPrint: true,
      });
      expect(result.sql).toStrictEqual(
        'select * from (\n' +
          '  select /*+ first_rows(10) */ t.*, rownum row$number from (\n' +
          '    select * from table1\n' +
          '  ) t where rownum <= 14\n' +
          ') where row$number >= 5',
      );
    });

    it('should serialize "limit" ordered', () => {
      const query = Select().from('table1').orderBy('id').limit(10);
      const result = query.generate({ dialect: 'oracle' });
      expect(result.sql).toStrictEqual(
        'select * from (select /*+ first_rows(10) */ t.*, rownum row$number ' +
          'from (select * from table1 order by id) t where rownum <= 10)',
      );
    });

    it('should serialize "limit" ordered pretty print', () => {
      const query = Select().from('table1').orderBy('id').offset(21).limit(10);
      const result = query.generate({
        dialect: 'oracle',
        prettyPrint: true,
      });
      expect(result.sql).toStrictEqual(
        'select * from (\n' +
          '  select /*+ first_rows(10) */ t.*, rownum row$number from (\n' +
          '    select * from table1\n' +
          '    order by id\n' +
          '  ) t where rownum <= 31\n' +
          ') where row$number >= 22',
      );
    });
  });

  describe('oracle-dialect:Oracle version >= 12', () => {
    it('should serialize "limit"', () => {
      const query = Select().from('table1').limit(10);
      const result = query.generate({
        dialect: 'oracle',
        dialectVersion: '12',
      });
      expect(result.sql).toStrictEqual(
        'select * from table1 FETCH FIRST 10 ROWS ONLY',
      );
    });

    it('should serialize "limit" pretty print', () => {
      const query = Select().from('table1').limit(10);
      const result = query.generate({
        dialect: 'oracle',
        dialectVersion: '12',
        prettyPrint: true,
      });
      expect(result.sql).toStrictEqual(
        'select * from table1\nFETCH FIRST 10 ROWS ONLY',
      );
    });

    it('should serialize "offset"', () => {
      const query = Select().from('table1').offset(4);
      const result = query.generate({
        dialect: 'oracle',
        dialectVersion: '12',
      });
      expect(result.sql).toStrictEqual('select * from table1 OFFSET 4 ROWS');
    });

    it('should serialize "limit/offset"', () => {
      const query = Select().from('table1').offset(4).limit(10);
      const result = query.generate({
        dialect: 'oracle',
        dialectVersion: '12',
      });
      expect(result.sql).toStrictEqual(
        'select * from table1 OFFSET 4 ROWS FETCH NEXT 10 ROWS ONLY',
      );
    });

    it('should serialize "limit/offset" pretty print', () => {
      const query = Select().from('table1').offset(4).limit(10);
      const result = query.generate({
        dialect: 'oracle',
        dialectVersion: '12',
        prettyPrint: true,
      });
      expect(result.sql).toStrictEqual(
        'select * from table1\nOFFSET 4 ROWS FETCH NEXT 10 ROWS ONLY',
      );
    });
  });
  it('should write ILike as lower() like lower(), as oracle has no ILIKE', () => {
    const query = Select()
      .from('table1')
      .where(
        ILike('name', Param('p')),
        NotILike('code', 'a!%', { escape: '!' }),
      );
    const result = query.generate({ dialect: 'oracle', params: { p: 'Ab%' } });
    expect(result.sql).toStrictEqual(
      'select * from table1 where lower(name) like lower(:p) and ' +
        "lower(code) not like lower('a!%') escape '!'",
    );
  });

  it('should write a Buffer as a binary literal', () => {
    /* Oracle reads no X'..' literal. */
    const query = Insert('table1', { b: Buffer.from([0, 255, 39, 92]) });
    const result = query.generate({ dialect: 'oracle' });
    expect(result.sql).toStrictEqual(
      "insert into table1 (b) values (hextoraw('00ff275c'))",
    );
  });
});
