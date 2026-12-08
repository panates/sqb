import { expect } from 'expect';
import { Select, SerializationType, Union } from '../../src/index.js';

describe('builder:serialize "Union"', () => {
  const options = {
    dialect: 'test',
    prettyPrint: false,
  };
  const query1 = Select('id', 'name').from('table1');
  const query2 = Select('id', 'name').from('table2');

  it('should initialize Union', () => {
    expect(Union([query1, query2], 'all')._type).toStrictEqual(
      SerializationType.UNION_QUERY,
    );
  });

  it('should serialize UNION query', () => {
    const query = Union([query1, query2]);
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      `select id, name from table1 UNION select id, name from table2`,
    );
  });

  it('should serialize UNION ALL query', () => {
    const query = Union([query1, query2], 'all');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      `select id, name from table1 UNION ALL select id, name from table2`,
    );
  });

  it('should be a from() table with an alias', () => {
    const query = Select('u.id')
      .from(Union([query1, query2]).as('u'))
      .where({ 'u.id >': 1 });
    expect(query.generate(options).sql).toStrictEqual(
      'select u.id from (select id, name from table1 UNION select id, name from table2) u where u.id > 1',
    );
  });

  it('should require an alias as a from() table', () => {
    const query = Select().from(Union([query1, query2]));
    expect(() => query.generate(options)).toThrow(TypeError);
  });
});
