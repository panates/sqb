import { expect } from 'expect';
import {
  Eq,
  Param,
  Raw,
  Select,
  SerializationType,
  Update,
} from '../../src/index.js';

describe('builder:Serialize update query', () => {
  const options = {
    dialect: 'test',
    prettyPrint: false,
  };

  it('should initialize Update', () => {
    const q = Update('table1', { id: 1 });
    expect(q && q._type).toStrictEqual(SerializationType.UPDATE_QUERY);
  });

  it('should serialize update', () => {
    const query = Update('table1', { id: 2, name: 'aaa' }).where(Eq('id', 1));
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      "update table1 set id = 2, name = 'aaa' where id = 1",
    );
  });

  it('should keep line breaks inside a string literal', () => {
    const query = Update('table1', { readme: '# Doc\n\nWhat it does.' }).where(
      Eq('id', 1),
    );
    expect(query.generate(options).sql).toStrictEqual(
      "update table1 set readme = '# Doc\n\nWhat it does.' where id = 1",
    );
    expect(query.generate({ ...options, prettyPrint: true }).sql).toStrictEqual(
      "update table1 set \n  readme = '# Doc\n\nWhat it does.'\nwhere id = 1",
    );
  });

  it('should pass raw as table name', () => {
    const query = Update(Raw('table1'), { id: 2, name: 'aaa' }).where(
      Eq('id', 1),
    );
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      "update table1 set id = 2, name = 'aaa' where id = 1",
    );
  });

  it('should use select query as value', () => {
    const query = Update('table1', {
      id: 2,
      name: Select('name').from('table2'),
    }).where(Eq('id', 1));
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      'update table1 set id = 2, name = (select name from table2) where id = 1',
    );
  });

  it('should validate first (tableName) argument', () => {
    expect(() =>
      // @ts-ignore
      Update(null, { id: 1, name: 'aaa' }),
    ).toThrow('required as first argument');
  });

  it('should validate second (values) argument', () => {
    expect(() => Update('table1', [1, 'aaa'])).toThrow(
      'instance required as second argument',
    );
    // @ts-expect-error checks the runtime validation of a wrong type
    expect(() => Update('table1', 'sdfds')).toThrow(
      'instance required as second argument',
    );
  });

  it('should serialize params with "values" argument: COLON', () => {
    const query = Update('table1', { id: Param('id'), name: Param('name') });
    const result = query.generate(
      Object.assign(
        {
          params: {
            id: 1,
            name: 'Abc',
          },
          ...options,
        },
        options,
      ),
    );
    expect(result.sql).toStrictEqual(
      'update table1 set id = :id, name = :name',
    );
    expect(result.params).toStrictEqual({
      id: 1,
      name: 'Abc',
    });
  });

  it('should serialize params with query.params', () => {
    const query = Update('table1', {
      id: Param('id'),
      name: Param('name'),
    }).values({
      id: 1,
      name: 'Abc',
    });
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      'update table1 set id = :id, name = :name',
    );
    expect(result.params).toStrictEqual({
      id: 1,
      name: 'Abc',
    });
  });

  it('should validate query.params', () => {
    expect(() =>
      Update('table1', { id: Param('id'), name: /name/ }).values([1, 'Abc']),
    ).toThrow('Invalid argument');
  });

  it('should escape reserved words in the SET clause', () => {
    const query = Update('table1', { id: 2, with: 'aaa' }).where(Eq('id', 1));
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      `update table1 set id = 2, "with" = 'aaa' where id = 1`,
    );
  });

  it('should serialize update with returning', () => {
    const query = Update('table1', { id: 1, name: 'aaa' }).returning(
      'id',
      'name as n',
    );
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      "update table1 set id = 1, name = 'aaa' returning id, name as n",
    );
  });

  it('should bind values as params if strictParams=true', () => {
    const query = Update('table1', { name: 'a\nb', active: true }).where(
      Eq('id', 1),
    );
    const result = query.generate({ ...options, strictParams: true });
    expect(result.sql).toStrictEqual(
      'update table1 set name = :P_1, active = :P_2 where id = :P_3',
    );
    expect(result.params).toStrictEqual({ P_1: 'a\nb', P_2: true, P_3: 1 });
  });

  it('should reject Raw or Select input', () => {
    expect(() => Update('table1', Raw('a = 1') as any)).toThrow(TypeError);
    expect(() => Update('table1', Select().from('t2') as any)).toThrow(
      TypeError,
    );
    expect(() => Update('table1', [1] as any)).toThrow(TypeError);
  });

  /* panates/sqb#151: a Buffer reached the statement as its JSON text. */
  it('should write a Buffer as a binary literal in set and where', () => {
    const query = Update('table1', { b: Buffer.from('ab') }).where(
      Eq('b', Buffer.from('cd')),
    );
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      "update table1 set b = X'6162' where b = X'6364'",
    );
  });

  it('should bind a Buffer in set and where if strictParams=true', () => {
    const query = Update('table1', { b: Buffer.from('ab') }).where(
      Eq('b', new Uint8Array([99, 100])),
    );
    const result = query.generate({ ...options, strictParams: true });
    expect(result.sql).toStrictEqual(
      'update table1 set b = :P_1 where b = :P_2',
    );
    expect(Buffer.isBuffer(result.params.P_1)).toStrictEqual(true);
    expect(Buffer.isBuffer(result.params.P_2)).toStrictEqual(true);
    expect(result.params.P_2.toString('hex')).toStrictEqual('6364');
  });
});
