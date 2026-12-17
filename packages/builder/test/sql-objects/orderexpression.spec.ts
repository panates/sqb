import { expect } from 'expect';
import {
  Asc,
  Case,
  Count,
  Desc,
  Eq,
  Field,
  Lower,
  Raw,
  Select,
} from '../../src/index.js';

describe('builder:serialize "OrderExpressionClass"', () => {
  const options = {
    dialect: 'test',
    prettyPrint: false,
  };

  it('should sort by an expression, ascending', () => {
    const query = Select()
      .from('table1')
      .orderBy(Asc(Lower(Field('name'))));
    expect(query.generate(options).sql).toStrictEqual(
      'select * from table1 order by lower(name)',
    );
  });

  it('should sort by an expression, descending', () => {
    const query = Select().from('table1').orderBy(Desc(Count()), 'name');
    expect(query.generate(options).sql).toStrictEqual(
      'select * from table1 order by count(*) desc, name',
    );
  });

  it('should sort by raw SQL', () => {
    const query = Select()
      .from('table1')
      .orderBy(Desc(Raw("word_similarity(name, 'x')")));
    expect(query.generate(options).sql).toStrictEqual(
      "select * from table1 order by word_similarity(name, 'x') desc",
    );
  });

  it('should bind a value carried by the expression', () => {
    /* The reason the wrapper exists at all: a ranking expression holds user
       input, and `strictParams` - which `@sqb/connect` always sets - has to
       bind it instead of writing it into the text. */
    const rank = Case().when(Eq('code', 'abc')).then(0).else(1);
    const result = Select()
      .from('table1')
      .orderBy(rank, Desc('code'))
      .generate({ ...options, strictParams: true });
    expect(result.sql).toStrictEqual(
      'select * from table1 order by case when code = :P_1 then 0 else 1 end, code desc',
    );
    expect(result.params).toStrictEqual({ P_1: 'abc' });
  });

  it('should make an OrderColumn of a column string', () => {
    /* A string goes through the one column parser rather than a second one,
       so a reserved word is still quoted and the format is still checked. */
    const query = Select().from('table1').orderBy(Desc('table1.field1'));
    expect(query.generate(options).sql).toStrictEqual(
      'select * from table1 order by table1.field1 desc',
    );
    expect(() => Select().from('table1').orderBy(Asc('1sch.field1'))).toThrow(
      'does not match order column format',
    );
  });

  it("should let the direction win over the string's own sign", () => {
    const asc = Select().from('table1').orderBy(Asc('-field1'));
    expect(asc.generate(options).sql).toStrictEqual(
      'select * from table1 order by field1',
    );
    const desc = Select().from('table1').orderBy(Desc('field1 asc'));
    expect(desc.generate(options).sql).toStrictEqual(
      'select * from table1 order by field1 desc',
    );
  });
});
