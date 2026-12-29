import {
  Eq,
  ILike,
  In,
  Insert,
  Like,
  NotILike,
  Param,
  Select,
  SerializerRegistry,
  Update,
} from '@sqb/builder';
import { expect } from 'expect';
import { MariadbSerializer } from '../src/mariadb-serializer.js';

describe('mariadb-dialect:MariadbSerializer', () => {
  const mariadbSerializer = new MariadbSerializer();
  before(() => SerializerRegistry.register(mariadbSerializer));
  after(() => SerializerRegistry.unRegister(mariadbSerializer));

  it('should replace "= null" to "is null": test1', () => {
    const query = Select().from('table1').where({ ID: null });
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual('select * from table1 where ID is null');
  });

  it('should replace "= null" to "is null": test2', () => {
    const query = Select().from('table1').where(Eq('ID', null));
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual('select * from table1 where ID is null');
  });

  it('should replace "!= null" to "is not null"', () => {
    const query = Select().from('table1').where({ 'ID !=': null });
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID is not null',
    );
  });

  it('should serialize reserved word', () => {
    const query = Select('call').from('table1');
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual('select "call" from table1');
  });

  it('should serialize a MariaDB-only reserved word not reserved by MySQL', () => {
    const query = Select('offset').from('table1');
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual('select "offset" from table1');
  });

  it('should serialize "limit"', () => {
    const query = Select().from('table1').limit(10);
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual('select * from table1 LIMIT 10');
  });

  it('should serialize "offset" (requires a LIMIT clause in MariaDB)', () => {
    const query = Select().from('table1').offset(4);
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual(
      'select * from table1 LIMIT 18446744073709551615 OFFSET 4',
    );
  });

  it('should serialize "limit/offset"', () => {
    const query = Select().from('table1').offset(4).limit(10);
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual('select * from table1 LIMIT 10 OFFSET 4');
  });

  it('should serialize "limit" pretty print', () => {
    const query = Select().from('table1').limit(10);
    const result = query.generate({ dialect: 'mariadb', prettyPrint: true });
    expect(result.sql).toStrictEqual('select * from table1\nLIMIT 10');
  });

  it('should serialize params', () => {
    const query = Select()
      .from('table1')
      .where(Eq('ID', Param('ID')));
    const result = query.generate({
      dialect: 'mariadb',
      params: { ID: 5 },
    });
    expect(result.sql).toStrictEqual('select * from table1 where ID = :ID');
    expect(result.params).toStrictEqual({ ID: 5 });
  });

  it('should serialize array parameter with "in" operator', () => {
    const query = Select()
      .from('table1')
      .where(Eq('ID', Param('ID')));
    const result = query.generate({
      dialect: 'mariadb',
      params: { ID: [1, 2, 3] },
    });
    /* One placeholder per element, every one of them bound. The list used to
       be written into the SQL text as `in (1,2,3)`, which is the shape
       GHSA-3gqm-vr8f-497q broke out of with a string element. */
    expect(result.sql).toStrictEqual(
      'select * from table1 where ID in (:ID_1,:ID_2,:ID_3)',
    );
    expect(result.params).toStrictEqual({ ID_1: 1, ID_2: 2, ID_3: 3 });
  });

  it('should serialize boolean values as 1/0', () => {
    const query = Select().from('table1').where({ active: true });
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual('select * from table1 where active = 1');
  });

  it('should NOT strip the RETURNING clause on INSERT (unlike MySQL)', () => {
    const query = Insert('table1', { id: 1, name: 'aaa' }).returning(
      'id',
      'name',
    );
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual(
      "insert into table1 (id, name) values (1, 'aaa') returning id, name",
    );
  });

  // Note: @sqb/builder's Delete class doesn't currently expose a
  // .returning() method (only Insert/Update do), so DELETE ... RETURNING
  // can't be constructed through the query builder yet. The dialect and
  // adapter still handle it correctly at the SQL-text level for forward
  // compatibility, but there's nothing to test through the builder API
  // today.

  it('should strip the RETURNING clause on UPDATE (MariaDB does not support it)', () => {
    const query = Update('table1', { name: 'aaa' })
      .where(Eq('id', 1))
      .returning('id');
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual(
      "update table1 set name = 'aaa' where id = 1",
    );
  });

  it('should expand a list synthesized by strictParams', () => {
    /* `@sqb/connect` always sets `strictParams`, so a caller's literal list
       becomes a generated `P_n` parameter before the dialect hook sees it.
       The expansion keys off the comparison operand, which the generated
       parameter is, so it happens for every query type and not only the two
       the old query-type guard let through. */
    const update = Update('table1', { x: 1 })
      .where(In('a', ['one', 'two']))
      .generate({ dialect: 'mariadb', strictParams: true });
    expect(update.sql).toStrictEqual(
      'update table1 set x = :P_1 where a in (:P_2_1,:P_2_2)',
    );
    const select = Select()
      .from('table1')
      .where(In('a', ['one', 'two']))
      .generate({ dialect: 'mariadb', strictParams: true });
    expect(select.sql).toStrictEqual(
      'select * from table1 where a in (:P_1_1,:P_1_2)',
    );
  });
  it('should write ILike as lower() like lower(), as mariadb has no ILIKE', () => {
    const query = Select()
      .from('table1')
      .where(
        ILike('name', Param('p')),
        NotILike('code', 'a!%', { escape: '!' }),
      );
    const result = query.generate({ dialect: 'mariadb', params: { p: 'Ab%' } });
    expect(result.sql).toStrictEqual(
      'select * from table1 where lower(name) like lower(:p) and ' +
        "lower(code) not like lower('a!%') escape '!'",
    );
  });

  it('should write a Buffer as a binary literal', () => {
    /* the standard hex literal. */
    const query = Insert('table1', { b: Buffer.from([0, 255, 39, 92]) });
    const result = query.generate({ dialect: 'mariadb' });
    expect(result.sql).toStrictEqual(
      "insert into table1 (b) values (X'00ff275c')",
    );
  });

  it('should double a backslash used as the LIKE escape character', () => {
    /* MariaDB reads a backslash inside a literal as an escape, so the
       standard `escape '\\'` would leave the literal open. */
    const query = Select()
      .from('table1')
      .where(Like('name', 'a%', { escape: '\\' }));
    expect(query.generate({ dialect: 'mariadb' }).sql).toStrictEqual(
      "select * from table1 where name like 'a%' escape '\\\\'",
    );
  });
});
