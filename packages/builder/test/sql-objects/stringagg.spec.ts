import { expect } from 'expect';
import {
  Field,
  Select,
  SerializationType,
  StringAgg,
} from '../../src/index.js';

describe('builder:serialize "StringAGG"', () => {
  const options = {
    dialect: 'test',
    prettyPrint: false,
  };

  it('should initialize StringAGG', () => {
    expect(StringAgg('A')._type).toStrictEqual(
      SerializationType.STRINGAGG_STATEMENT,
    );
  });

  it('should serialize values', () => {
    const query = Select(StringAgg('ABC')).from('table1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(`select string_agg(ABC,',') from table1`);
  });

  it('should serialize Field names', () => {
    const query = Select(StringAgg(Field('a'))).from('table1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(`select string_agg(a,',') from table1`);
  });

  it('should serialize sub query', () => {
    const query = Select(StringAgg(Select().from('table2'))).from('table1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      `select string_agg((select * from table2),',') from table1`,
    );
  });

  it('should serialize alias', () => {
    const query = Select(StringAgg(Field('a')).as('col1')).from('table1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      `select string_agg(a,',') col1 from table1`,
    );
  });

  it('should serialize delimiter', () => {
    const query = Select(StringAgg(Field('a')).delimiter('&')).from('table1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(`select string_agg(a,'&') from table1`);
  });

  it('should serialize order by', () => {
    const query = Select(
      StringAgg(Field('a')).delimiter('&').orderBy('a', 'b'),
    ).from('table1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      `select string_agg(a,'&' order by a, b) from table1`,
    );
  });

  it('should escape the delimiter as a string literal', () => {
    const query = Select(StringAgg('a', "x' or '1'='1")).from('table1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual(
      `select string_agg(a,'x'' or ''1''=''1') from table1`,
    );
  });
});
