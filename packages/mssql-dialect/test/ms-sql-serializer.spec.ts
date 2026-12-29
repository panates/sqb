import {
  Eq,
  ILike,
  In,
  Insert,
  NotILike,
  Param,
  Select,
  SerializerRegistry,
  Update,
} from '@sqb/builder';
import { expect } from 'expect';
import { MSSqlSerializer } from '../src/ms-sql-serializer.js';

describe('mssql-dialect:MSSqlSerializer', () => {
  const mssqlSerializer = new MSSqlSerializer();
  before(() => SerializerRegistry.register(mssqlSerializer));
  after(() => SerializerRegistry.unRegister(mssqlSerializer));

  it('should replace "= null" to "is null"', () => {
    const query = Select().from('table1').where({ ID: null });
    const result = query.generate({ dialect: 'mssql' });
    expect(result.sql).toStrictEqual('select * from table1 where ID is null');
  });

  it('should replace "!= null" to "is not null"', () => {
    const query = Select().from('table1').where({ 'ID !=': null });
    const result = query.generate({ dialect: 'mssql' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID is not null',
    );
  });

  it('should serialize MSSQL-specific reserved words', () => {
    const query = Select('top', 'cursor', 'identity').from('table1');
    const result = query.generate({ dialect: 'mssql' });
    expect(result.sql).toStrictEqual(
      'select "top", "cursor", "identity" from table1',
    );
  });

  it('should serialize "limit" (requires OFFSET and an ORDER BY in T-SQL)', () => {
    const query = Select().from('table1').as('t1').limit(10);
    const result = query.generate({ dialect: 'mssql' });
    expect(result.sql).toStrictEqual(
      'select * from table1 ORDER BY (SELECT NULL) OFFSET 0 ROWS FETCH NEXT 10 ROWS ONLY',
    );
  });

  it('should serialize "limit" pretty print', () => {
    const query = Select().from('table1').as('t1').limit(10);
    const result = query.generate({ dialect: 'mssql', prettyPrint: true });
    expect(result.sql).toStrictEqual(
      'select * from table1\nORDER BY (SELECT NULL)\nOFFSET 0 ROWS FETCH NEXT 10 ROWS ONLY',
    );
  });

  it('should serialize "limit/offset"', () => {
    const query = Select().from('table1').offset(4).limit(10);
    const result = query.generate({ dialect: 'mssql' });
    expect(result.sql).toStrictEqual(
      'select * from table1 ORDER BY (SELECT NULL) OFFSET 4 ROWS FETCH NEXT 10 ROWS ONLY',
    );
  });

  it('should not add ORDER BY (SELECT NULL) when an ORDER BY is already present', () => {
    const query = Select().from('table1').orderBy('id').limit(10);
    const result = query.generate({ dialect: 'mssql' });
    expect(result.sql).toStrictEqual(
      'select * from table1 order by id OFFSET 0 ROWS FETCH NEXT 10 ROWS ONLY',
    );
  });

  it('should serialize params', () => {
    const query = Select()
      .from('table1')
      .where({ ID: Param('ID') });
    const result = query.generate({
      dialect: 'mssql',
      params: { ID: 5 },
    });
    expect(result.sql).toStrictEqual('select * from table1 where ID = @ID');
    expect(result.params).toStrictEqual({ ID: 5 });
  });

  it('should serialize array parameter with "in" operator', () => {
    const query = Select()
      .from('table1')
      .where(Eq('ID', Param('ID')));
    const result = query.generate({
      dialect: 'mssql',
      params: { ID: [1, 2, 3] },
    });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID in (1,2,3)',
    );
    expect(result.params).not.toBeDefined();
  });

  it('should serialize boolean values as 1/0', () => {
    const query = Select().from('table1').where({ active: true });
    const result = query.generate({ dialect: 'mssql' });
    expect(result.sql).toStrictEqual('select * from table1 where active = 1');
  });

  it('should strip the RETURNING clause (OUTPUT is injected by the connection)', () => {
    const query = Insert('table1', { name: 'a' }).returning('id');
    const result = query.generate({ dialect: 'mssql' });
    expect(result.sql).not.toMatch(/returning/i);
  });

  it("should expand a list in an update's where clause", () => {
    /* This used to emit `in @names`, which the server rejects: the rewrite
       was gated on the query type and only SELECT and DELETE passed. */
    const result = Update('table1', { x: 1 })
      .where(In('a', Param('names')))
      .generate({ dialect: 'mssql', params: { names: ['one', 'two'] } });
    expect(result.sql).toStrictEqual(
      "update table1 set x = 1 where a in ('one','two')",
    );
  });

  it('should leave an array value in an insert bound whole', () => {
    /* The same hook sees a value, which must not be rewritten. */
    const result = Insert('table1', { a: [1, 2] }).generate({
      dialect: 'mssql',
      strictParams: true,
    });
    expect(result.sql).toStrictEqual('insert into table1 (a) values (@P_1)');
    expect(result.params).toStrictEqual({ P_1: [1, 2] });
  });

  it('should expand a list synthesized by strictParams', () => {
    /* `@sqb/connect` always sets `strictParams`, so a caller's literal list
       becomes a generated `P_n` parameter before the dialect hook sees it.
       The expansion keys off the comparison operand, which the generated
       parameter is, so it happens for every query type and not only the two
       the old query-type guard let through. */
    const update = Update('table1', { x: 1 })
      .where(In('a', ['one', 'two']))
      .generate({ dialect: 'mssql', strictParams: true });
    expect(update.sql).toStrictEqual(
      "update table1 set x = @P_1 where a in ('one','two')",
    );
    const select = Select()
      .from('table1')
      .where(In('a', ['one', 'two']))
      .generate({ dialect: 'mssql', strictParams: true });
    expect(select.sql).toStrictEqual(
      "select * from table1 where a in ('one','two')",
    );
  });
  it('should write ILike as lower() like lower(), as mssql has no ILIKE', () => {
    const query = Select()
      .from('table1')
      .where(
        ILike('name', Param('p')),
        NotILike('code', 'a!%', { escape: '!' }),
      );
    const result = query.generate({ dialect: 'mssql', params: { p: 'Ab%' } });
    expect(result.sql).toStrictEqual(
      'select * from table1 where lower(name) like lower(@p) and ' +
        "lower(code) not like lower('a!%') escape '!'",
    );
  });

  it('should write a Buffer as a binary literal', () => {
    /* SQL Server's binary constant. */
    const query = Insert('table1', { b: Buffer.from([0, 255, 39, 92]) });
    const result = query.generate({ dialect: 'mssql' });
    expect(result.sql).toStrictEqual(
      'insert into table1 (b) values (0x00ff275c)',
    );
  });
});
