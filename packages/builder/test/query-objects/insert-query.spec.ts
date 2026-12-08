import { expect } from 'expect';
import {
  Insert,
  Param,
  Raw,
  Select,
  SerializationType,
} from '../../src/index.js';

describe('builder:Serialize insert query', () => {
  const options = {
    dialect: 'test',
    prettyPrint: false,
  };

  it('should initialize Insert', () => {
    const q = Insert('table1', { id: 1 });
    expect(q && q._type).toStrictEqual(SerializationType.INSERT_QUERY);
  });

  it('should serialize insert', () => {
    const query = Insert('table1', { id: 1, name: 'aaa' });
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      "insert into table1 (id, name) values (1, 'aaa')",
    );
  });

  it('should serialize insert.into', () => {
    const query = Insert('table1', { id: 1, name: 'aaa' });
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      "insert into table1 (id, name) values (1, 'aaa')",
    );
  });

  it('should pass raw as table name', () => {
    const query = Insert(Raw('table1'), { id: 1, name: 'aaa' });
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      "insert into table1 (id, name) values (1, 'aaa')",
    );
  });

  it('should validate first (tableName) argument', () => {
    expect(
      // @ts-ignore
      () => Insert(null, { id: 1, name: 'aaa' }),
    ).toThrow('as first argument');
  });

  it('should validate second (values) argument', () => {
    expect(() => Insert('table1', [1, 'aaa'])).toThrow('as second argument');
    // @ts-expect-error checks the runtime validation of a wrong type
    expect(() => Insert('table1', 'sdfds')).toThrow('as second argument');
  });

  it('should serialize params with "values" argument', () => {
    const query = Insert('table1', { id: Param('id'), name: Param('name') });
    const result = query.generate(
      Object.assign(
        {
          params: {
            id: 1,
            name: 'Abc',
          },
        },
        options,
      ),
    );
    expect(result.sql).toStrictEqual(
      'insert into table1 (id, name) values (:id, :name)',
    );
    expect(result.params).toStrictEqual({
      id: 1,
      name: 'Abc',
    });
  });

  it('should serialize params with query.params', () => {
    const query = Insert('table1', {
      id: Param('id'),
      name: Param('name'),
    }).values({
      id: 1,
      name: 'Abc',
    });
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      'insert into table1 (id, name) values (:id, :name)',
    );
    expect(result.params).toStrictEqual({
      id: 1,
      name: 'Abc',
    });
  });

  it('should validate query.params', () => {
    expect(() =>
      Insert('table1', { id: /id/, name: /name/ }).values([1, 'Abc']),
    ).toThrow('Invalid argument');
  });

  it('should serialize insert/select query', () => {
    const query = Insert(
      'table1',
      Select('id', 'the_name name').from('table2'),
    );
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      'insert into table1 (id, name) select id, the_name as name from table2',
    );
  });

  it('should serialize insert/select query with prettyPrint', () => {
    const query = Insert(
      'table1',
      Select('id', 'the_name name').from('table2'),
    );
    const result = query.generate({ dialect: 'test', prettyPrint: true });
    expect(result.sql).toStrictEqual(
      'insert into table1 (id, name)\nselect id, the_name as name from table2',
    );
  });

  it('should leave out the column list when a select column has no name', () => {
    const query = Insert('table1', Select().from('table2'));
    expect(query.generate(options).sql).toStrictEqual(
      'insert into table1 select * from table2',
    );
    const query2 = Insert('table1', Select('id', Raw('1 + 1')).from('table2'));
    expect(query2.generate(options).sql).toStrictEqual(
      'insert into table1 select id, 1 + 1 from table2',
    );
  });

  it('should serialize insert with Raw input', () => {
    const query = Insert('table1', Raw('(id) values (1)')).returning('id');
    expect(query.generate(options).sql).toStrictEqual(
      'insert into table1 (id) values (1) returning id',
    );
  });

  it('should escape reserved words in the column list', () => {
    const query = Insert('table1', { id: 1, with: 'aaa' });
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      `insert into table1 (id, "with") values (1, 'aaa')`,
    );
  });

  it('should serialize insert with returning', () => {
    const query = Insert('table1', { id: 1, name: 'aaa' }).returning(
      'id',
      'update as u1',
    );
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      `insert into table1 (id, name) values (1, 'aaa') returning id, "update" as u1`,
    );
    expect(result.returningFields).toStrictEqual([
      { field: 'id', alias: undefined },
      { field: 'update', alias: 'u1' },
    ]);
  });

  it('should validate returning() arguments', () => {
    expect(() =>
      Insert('table1', { id: 1, name: 'aaa' })
        // @ts-ignore
        .returning(null),
    ).not.toThrow();
    expect(() =>
      Insert('table1', { id: 1, name: 'aaa' })
        // @ts-ignore
        .returning('123'),
    ).toThrow('does not match');
  });

  it('should bind values as params if strictParams=true', () => {
    const query = Insert('table1', {
      id: 1,
      name: 'a\nb',
      tags: ['x', 'y'],
      created: new Date(2024, 0, 1),
      data: { a: 1 },
      note: null,
      raw: Raw('now()'),
    });
    const result = query.generate({ ...options, strictParams: true });
    expect(result.sql).toStrictEqual(
      'insert into table1 (id, name, tags, created, data, note, raw) values ' +
        "(:P_1, :P_2, :P_3, '2024-01-01', '{\"a\":1}', null, now())",
    );
    expect(result.params).toStrictEqual({
      P_1: 1,
      P_2: 'a\nb',
      P_3: ['x', 'y'],
    });
  });
});
