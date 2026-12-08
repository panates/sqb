import { expect } from 'expect';
import { Select, TableName } from '../../src/index.js';

describe('builder:serialize "TableName"', () => {
  const options = {
    dialect: 'test',
    prettyPrint: false,
  };

  it('should init with string', () => {
    let tableName = new TableName('table1');
    expect(tableName.table).toStrictEqual('table1');
    tableName = TableName('table1 t');
    expect(tableName.table).toStrictEqual('table1');
    expect(tableName.alias).toStrictEqual('t');
    tableName = TableName('sch.table1 t');
    expect(tableName.schema).toStrictEqual('sch');
    expect(tableName.table).toStrictEqual('table1');
    expect(tableName.alias).toStrictEqual('t');
  });

  it('should init with object', () => {
    const tableName = TableName({
      table: 'table1',
      alias: 't1',
      schema: 'sch',
    });
    expect(tableName.schema).toStrictEqual('sch');
    expect(tableName.table).toStrictEqual('table1');
    expect(tableName.alias).toStrictEqual('t1');
  });

  it('should serialize (table)', () => {
    const query = Select().from('table1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual('select * from table1');
  });

  it('should serialize (table alias)', () => {
    const query = Select().from('table1 t1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual('select * from table1 t1');
  });

  it('should serialize (schema.table)', () => {
    const query = Select().from('schema1.table1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual('select * from schema1.table1');
  });

  it('should serialize (schema.table alias)', () => {
    const query = Select().from('schema1.table1 t1');
    const result = query.generate(options);
    expect(result.sql).toStrictEqual('select * from schema1.table1 t1');
  });

  it('should validate schema name', () => {
    expect(() => Select().from('1sch.table1')).toThrow(
      'does not match table name format',
    );
  });

  it('should validate table name', () => {
    expect(() => Select().from('sch.1table1')).toThrow(
      'does not match table name format',
    );
  });

  it('should validate alias', () => {
    expect(() => Select().from('sch.table1 c+')).toThrow(
      'does not match table name format',
    );
  });

  it('should accept an array of optimizer hint strings', () => {
    const t = TableName({ table: 't1', optimizerHint: ['h1', 'h2'] });
    expect(t.optimizerHint).toStrictEqual([{ hint: 'h1' }, { hint: 'h2' }]);
  });

  it('should accept an array of optimizer hint objects', () => {
    const t = TableName({
      table: 't1',
      optimizerHint: [{ hint: 'h1', dialect: ['oracle'] }, { hint: 'h2' }],
    });
    expect(t.optimizerHint).toStrictEqual([
      { hint: 'h1', dialect: ['oracle'] },
      { hint: 'h2', dialect: undefined },
    ]);
  });
});
