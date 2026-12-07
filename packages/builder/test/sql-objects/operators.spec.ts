import { expect } from 'expect';
import {
  And,
  Between,
  Eq,
  Exists,
  Gt,
  Gte,
  ILike,
  In,
  Is,
  IsNot,
  Like,
  Lt,
  Lte,
  Ne,
  Not,
  NotBetween,
  NotExists,
  NotILike,
  NotIn,
  NotLike,
  OperatorType,
  Or,
  Param,
  Raw,
  Select,
  SerializationType,
} from '../../src/index.js';

describe('builder:serialize "Operators"', () => {
  const options = {
    dialect: 'test',
    prettyPrint: false,
  };

  /*
   *
   */
  describe('builder:and operator', () => {
    it('should initialize', () => {
      const op = And();
      expect(op._type).toStrictEqual(SerializationType.LOGICAL_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.and);
    });

    it('should skip empty items', () => {
      const query = Select()
        .from('table1')
        // @ts-ignore
        .where(
          And(
            // @ts-ignore
            null,
            undefined,
            // @ts-ignore
            0,
            Eq('id', 1),
          ),
        );
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where (id = 1)');
    });

    it('should validate items are Operator', () => {
      expect(() =>
        // @ts-ignore
        And(new Date()),
      ).toThrow('type required');
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(And(Eq('id', 1), Eq('id', 2)));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where (id = 1 and id = 2)',
      );
    });

    it('should wrap native objects to operators', () => {
      const query = Select()
        .from('table1')
        .where({ and: [{ id: 1 }, { id: 2 }] }, { and: { id: 3 } });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where (id = 1 and id = 2) and (id = 3)',
      );
    });
  });

  /*
   *
   */
  describe('builder:or operator', () => {
    it('should initialize', () => {
      const op = Or();
      expect(op._type).toStrictEqual(SerializationType.LOGICAL_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.or);
    });

    it('should skip empty items', () => {
      // @ts-ignore
      const query = Select()
        .from('table1')
        .where(
          Or(
            // @ts-ignore
            null,
            undefined,
            // @ts-ignore
            0,
            Eq('id', 1),
          ),
        );
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where (id = 1)');
    });

    it('should validate items are Operator', () => {
      expect(() =>
        // @ts-ignore
        Or(new Date()),
      ).toThrow('type required');
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(Or(Eq('id', 1), Eq('id', 2)));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where (id = 1 or id = 2)',
      );
    });

    it('should serialize complex', () => {
      const query = Select()
        .from('table1')
        .where(Or(And(Eq('id', 1), Eq('id', 2)), Eq('id', 3)));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where ((id = 1 and id = 2) or id = 3)',
      );
    });

    it('should wrap native objects to operators', () => {
      const query = Select()
        .from('table1')
        .where({ OR: [{ id: 1 }, { id: 2 }] });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where (id = 1 or id = 2)',
      );
    });
  });

  /*
   *
   */
  describe('builder:eq (=) operator', () => {
    it('should initialize', () => {
      const op = Eq('id', 1);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.eq);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(Eq('id', 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id = 1');
    });

    it('should use SqlElement as first arg', () => {
      const query = Select()
        .from('table1')
        .where(Eq(Raw('id'), 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id = 1');
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(Eq('id', Param('id')));
      const result = query.generate(
        Object.assign({ params: { id: 1 } }, options),
      );
      expect(result.sql).toStrictEqual('select * from table1 where id = :id');
      expect(result.params.id).toStrictEqual(1);
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ a: 1, 'b=': 2, 'c =': 3 });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a = 1 and b = 2 and c = 3',
      );
    });

    it('should use sub select sqls', () => {
      const query = Select()
        .from('table1')
        .where({ a: Select('i').from('table2') });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a = (select i from table2)',
      );
    });
  });

  /*
   *
   */
  describe('builder:ne (!=) operator', () => {
    it('should initialize', () => {
      const op = Ne('id', 1);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.ne);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(Ne('id', 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id != 1');
    });

    it('should use SqlElement as first arg', () => {
      const query = Select()
        .from('table1')
        .where(Ne(Raw('id'), 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id != 1');
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(Ne('id', Param('id')));
      const result = query.generate(
        Object.assign({ params: { id: 1 } }, options),
      );
      expect(result.sql).toStrictEqual('select * from table1 where id != :id');
      expect(result.params.id).toStrictEqual(1);
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a!=': 1, 'b !=': 2 });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a != 1 and b != 2',
      );
    });
  });

  /*
   *
   */
  describe('builder:gt (>) operator', () => {
    it('should initialize', () => {
      const op = Gt('id', 1);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.gt);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(Gt('id', 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id > 1');
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a>': 1, 'b >': 2 });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a > 1 and b > 2',
      );
    });
  });

  /*
   *
   */
  describe('builder:lt (<) operator', () => {
    it('should initialize', () => {
      const op = Lt('id', 1);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.lt);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(Lt('id', 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id < 1');
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a<': 1, 'b <': 2 });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a < 1 and b < 2',
      );
    });
  });

  /*
   *
   */
  describe('builder:gte (>=) operator', () => {
    it('should initialize', () => {
      const op = Gte('id', 1);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.gte);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(Gte('id', 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id >= 1');
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a>=': 1, 'b >=': 2 });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a >= 1 and b >= 2',
      );
    });
  });

  /*
   *
   */
  describe('builder:lte (<=) operator', () => {
    it('should initialize', () => {
      const op = Lte('id', 1);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.lte);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(Lte('id', 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id <= 1');
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a<=': 1, 'b <=': 2 });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a <= 1 and b <= 2',
      );
    });
  });

  /*
   *
   */
  describe('builder:between operator', () => {
    it('should initialize', () => {
      const op = Between('id', 1, 3);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.between);
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(Between('id', 10, 20));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where id between 10 and 20',
      );
    });

    it('should serialize with one arg', () => {
      const query = Select()
        .from('table1')
        .where(Between('id', [10]));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where id between 10 and 10',
      );
    });

    it('should serialize with one array arg', () => {
      const query = Select()
        .from('table1')
        .where(Between('id', [10, 20]));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where id between 10 and 20',
      );
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(Between('id', Param('id1'), Param('id2')));
      const result = query.generate(
        Object.assign(
          {
            params: {
              id1: 1,
              id2: 5,
            },
          },
          options,
        ),
      );
      expect(result.sql).toStrictEqual(
        'select * from table1 where id between :id1 and :id2',
      );
      expect(result.params.id1).toStrictEqual(1);
      expect(result.params.id2).toStrictEqual(5);
    });

    it('should wrap native objects to operators', () => {
      const query = Select()
        .from('table1')
        .where({ 'a btw': [1, 2], 'b between': 2 });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a between 1 and 2 and b between 2 and 2',
      );
    });
  });

  /*
   *
   */
  describe('builder:notBetween operator', () => {
    it('should initialize', () => {
      const op = NotBetween('id', 1, 3);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.notBetween);
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(NotBetween('id', 10, 20));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where id not between 10 and 20',
      );
    });

    it('should serialize with one arg', () => {
      const query = Select()
        .from('table1')
        .where(NotBetween('id', [10]));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where id not between 10 and 10',
      );
    });

    it('should serialize with one array arg', () => {
      const query = Select()
        .from('table1')
        .where(NotBetween('id', [10, 20]));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where id not between 10 and 20',
      );
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(NotBetween('id', Param('id1'), Param('id2')));
      const result = query.generate(
        Object.assign(
          {
            params: {
              id1: 1,
              id2: 5,
            },
          },
          options,
        ),
      );
      expect(result.sql).toStrictEqual(
        'select * from table1 where id not between :id1 and :id2',
      );
      expect(result.params.id1).toStrictEqual(1);
      expect(result.params.id2).toStrictEqual(5);
    });

    it('should wrap native objects to operators', () => {
      const query = Select()
        .from('table1')
        .where({ 'a nbtw': [1, 2], 'b notBetween': 2 });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a not between 1 and 2 and b not between 2 and 2',
      );
    });
  });

  /*
   *
   */
  describe('builder:like operator', () => {
    it('should initialize', () => {
      const op = Like('id', '1');
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.like);
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(Like('name', "John's"), Like('id', '10'));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        "select * from table1 where name like 'John''s' and id like '10'",
      );
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(Like('name', Param('name')));
      const result = query.generate(
        Object.assign(
          {
            params: {
              name: 'John',
            },
          },
          options,
        ),
      );
      expect(result.sql).toStrictEqual(
        'select * from table1 where name like :name',
      );
      expect(result.params.name).toStrictEqual('John');
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a like': '1' });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual("select * from table1 where a like '1'");
    });

    it('should serialize the escape character', () => {
      const query = Select()
        .from('table1')
        .where(Like('name', Param('name'), { escape: '\\' }));
      const result = query.generate(
        Object.assign({ params: { name: 'a\\%b' } }, options),
      );
      expect(result.sql).toStrictEqual(
        "select * from table1 where name like :name escape '\\'",
      );
      expect(result.params.name).toStrictEqual('a\\%b');
    });

    it('should let the dialect quote the escape character', () => {
      /* The base escaper doubles the quote and leaves the backslash, which is
         standard SQL. MySQL and MariaDB read a backslash inside a literal as
         an escape, so `escape '\\'` there left the literal open and the
         server rejected the statement - the escape character is quoted by the
         dialect for that reason. */
      const query = Select()
        .from('table1')
        .where(Like('name', 'a%', { escape: '\\' }));
      expect(query.generate({ dialect: 'mysql' }).sql).toStrictEqual(
        "select * from table1 where name like 'a%' escape '\\\\'",
      );
      expect(query.generate({ dialect: 'mariadb' }).sql).toStrictEqual(
        "select * from table1 where name like 'a%' escape '\\\\'",
      );
      /* Every other dialect keeps the standard single backslash. */
      expect(query.generate({ dialect: 'postgres' }).sql).toStrictEqual(
        "select * from table1 where name like 'a%' escape '\\'",
      );
    });

    it('should double a quote used as the escape character', () => {
      const query = Select()
        .from('table1')
        .where(Like('name', "a'%b", { escape: "'" }));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        "select * from table1 where name like 'a''%b' escape ''''",
      );
    });

    it('should reject an escape that is not a single character', () => {
      expect(() => Like('name', 'a', { escape: '\\\\' })).toThrow(
        'single character',
      );
      expect(() => Like('name', 'a', { escape: '' })).toThrow(
        'single character',
      );
    });

    it('should carry the escape through notLike, iLike and notILike', () => {
      const gen = (op: any) =>
        Select().from('table1').where(op).generate(options).sql;
      expect(gen(NotLike('name', 'a', { escape: '\\' }))).toStrictEqual(
        "select * from table1 where name not like 'a' escape '\\'",
      );
      expect(gen(ILike('name', 'a', { escape: '\\' }))).toStrictEqual(
        "select * from table1 where name ilike 'a' escape '\\'",
      );
      expect(gen(NotILike('name', 'a', { escape: '\\' }))).toStrictEqual(
        "select * from table1 where name not ilike 'a' escape '\\'",
      );
    });
  });

  /*
   *
   */
  describe('builder:notLike operator', () => {
    it('should initialize', () => {
      const op = NotLike('id', '1');
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.notLike);
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(NotLike('name', "John's"), NotLike('id', '10'));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        "select * from table1 where name not like 'John''s' and id not like '10'",
      );
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(NotLike('name', Param('name')));
      const result = query.generate(
        Object.assign(
          {
            params: {
              name: 'John',
            },
          },
          options,
        ),
      );
      expect(result.sql).toStrictEqual(
        'select * from table1 where name not like :name',
      );
      expect(result.params.name).toStrictEqual('John');
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a !like': '1' });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        "select * from table1 where a not like '1'",
      );
    });
  });

  /*
   *
   */
  describe('builder:ilike operator', () => {
    it('should initialize', () => {
      const op = ILike('id', '1');
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.iLike);
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(ILike('name', "John's"), ILike('id', '10'));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        "select * from table1 where name ilike 'John''s' and id ilike '10'",
      );
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(ILike('name', Param('name')));
      const result = query.generate(
        Object.assign(
          {
            params: {
              name: 'John',
            },
          },
          options,
        ),
      );
      expect(result.sql).toStrictEqual(
        'select * from table1 where name ilike :name',
      );
      expect(result.params.name).toStrictEqual('John');
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a ilike': '1' });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        "select * from table1 where a ilike '1'",
      );
    });
  });

  /*
   *
   */
  describe('builder:notILike operator', () => {
    it('should initialize', () => {
      const op = NotILike('id', '1');
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.notILike);
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(NotILike('name', "John's"), NotILike('id', '10'));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        `select * from table1 where name not ilike 'John''s' and id not ilike '10'`,
      );
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(NotILike('name', Param('name')));
      const result = query.generate(
        Object.assign(
          {
            params: {
              name: 'John',
            },
          },
          options,
        ),
      );
      expect(result.sql).toStrictEqual(
        'select * from table1 where name not ilike :name',
      );
      expect(result.params.name).toStrictEqual('John');
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a !ilike': '1' });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        "select * from table1 where a not ilike '1'",
      );
    });
  });

  /*
   *
   */
  describe('builder:in operator', () => {
    it('should initialize', () => {
      const op = In('id', [1]);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.in);
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(Or(In('id', [1]), In('id', [4, 5, 6])));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where (id in (1) or id in (4,5,6))',
      );
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(In('id', Param('id')));
      const result = query.generate(
        Object.assign(
          {
            params: {
              id: [1, 2, 3],
            },
          },
          options,
        ),
      );
      expect(result.sql).toStrictEqual('select * from table1 where id in :id');
      expect(result.params.id).toStrictEqual([1, 2, 3]);
    });

    it('should wrap native objects to operators', () => {
      const query = Select()
        .from('table1')
        .where({ 'a in': 1, 'b in': [1, 2] });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a in (1) and b in (1,2)',
      );
    });

    it('should default a bare array value to "in" instead of literal equality', () => {
      const query = Select()
        .from('table1')
        .where({ id: [1, 2, 3] });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where id in (1,2,3)',
      );
    });

    it('should serialize as an always-false condition if list is empty', () => {
      const query = Select()
        .from('table1')
        .where(Or(In('id', [])));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where (1=0)');
    });
  });

  /*
   *
   */
  describe('builder:notIn operator', () => {
    it('should initialize', () => {
      const op = NotIn('id', [1]);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.notIn);
    });

    it('should serialize', () => {
      const query = Select()
        .from('table1')
        .where(Or(NotIn('id', [1]), NotIn('id', [4, 5, 6])));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where (id not in (1) or id not in (4,5,6))',
      );
    });

    it('should serialize params', () => {
      const query = Select()
        .from('table1')
        .where(NotIn('id', Param('id')));
      const result = query.generate(
        Object.assign(
          {
            params: {
              id: [1, 2, 3],
            },
          },
          options,
        ),
      );
      expect(result.sql).toStrictEqual(
        'select * from table1 where id not in :id',
      );
      expect(result.params.id).toStrictEqual([1, 2, 3]);
    });

    it('should serialize as an always-true condition if list is empty', () => {
      const query = Select()
        .from('table1')
        .where(Or(NotIn('id', [])));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where (1=1)');
    });

    it('should wrap native objects to operators', () => {
      const query = Select()
        .from('table1')
        .where({ 'a !in': 1, 'b !in': [1, 2] });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a not in (1) and b not in (1,2)',
      );
    });
  });

  /*
   *
   */
  describe('builder:is operator', () => {
    it('should initialize', () => {
      const op = Is('id', null);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.is);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(Is('id', null));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id is null');
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a.a is': null });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a.a is null',
      );
    });
  });

  /*
   *
   */
  describe('builder:not operator', () => {
    it('should initialize', () => {
      const op = IsNot('id', 1);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.isNot);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(IsNot('id', null));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where id is not null',
      );
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ 'a !is': null });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where a is not null',
      );
    });
  });

  /*
   *
   */
  describe('builder:exists operator', () => {
    const q = Select().from('table2');

    it('should initialize', () => {
      const op = Exists(q);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.exists);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(Exists(q));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where exists (select * from table2)',
      );
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ exists: q });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where exists (select * from table2)',
      );
    });
  });

  /*
   *
   */
  describe('builder:notExists operator', () => {
    const q = Select().from('table2');

    it('should initialize', () => {
      const op = NotExists(q);
      expect(op._type).toStrictEqual(SerializationType.COMPARISON_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.notExists);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(NotExists(q));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where not exists (select * from table2)',
      );
    });

    it('should wrap native objects to operators', () => {
      const query = Select().from('table1').where({ '!exists': q });
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where not exists (select * from table2)',
      );
    });
  });

  /*
   *
   */
  describe('builder:not operator', () => {
    const q = Eq('field1', 1);

    it('should initialize', () => {
      const op = Not(q);
      expect(op._type).toStrictEqual(SerializationType.NEGATIVE_EXPRESSION);
      expect(op._operatorType).toStrictEqual(OperatorType.not);
    });

    it('should serialize', () => {
      const query = Select().from('table1').where(Not(q));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where not field1 = 1',
      );
    });
  });

  /*
   *
   */
  describe('builder:common', () => {
    it('should use sub-select as expression', () => {
      const query = Select()
        .from('table1')
        .where(Eq(Select('id').from('table'), 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where (select id from table) = 1',
      );
    });

    it('should use raw as expression', () => {
      const query = Select()
        .from('table1')
        .where(Eq(Raw('id'), 1));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id = 1');
    });

    it('should use sub-select as value', () => {
      const query = Select()
        .from('table1')
        .where(Eq('id', Select('id').from('table')));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        'select * from table1 where id = (select id from table)',
      );
    });

    it('should use raw as value', () => {
      const query = Select()
        .from('table1')
        .where(Eq('id', Raw('1')));
      const result = query.generate(options);
      expect(result.sql).toStrictEqual('select * from table1 where id = 1');
    });

    it('should use Date as value', () => {
      const query = Select()
        .from('table1')
        .where(
          Eq('dt1', new Date(2017, 0, 15, 10, 30, 0, 0)),
          Eq('dt2', new Date(2017, 10, 1, 8, 5, 50, 0)),
        );
      const result = query.generate(options);
      expect(result.sql).toStrictEqual(
        "select * from table1 where dt1 = '2017-01-15 10:30:00' and dt2 = '2017-11-01 08:05:50'",
      );
    });

    it('should use a Temporal value, recognised by its toStringTag', () => {
      // A stub carrying the tag stands in for the real thing, so the suite does
      // not need Node's --harmony-temporal and the serializer is shown not to
      // depend on Temporal being present at all.
      const temporal = (tag: string, iso: string) =>
        ({ [Symbol.toStringTag]: tag, toString: () => iso }) as any;
      const query = Select()
        .from('table1')
        .where(
          Eq('d', temporal('Temporal.PlainDate', '2026-03-11')),
          Eq('w', temporal('Temporal.PlainDateTime', '2026-03-11T10:33:45.25')),
          Eq('i', temporal('Temporal.Instant', '2026-03-11T10:33:45.25Z')),
          Eq(
            'z',
            temporal(
              'Temporal.ZonedDateTime',
              '2026-03-11T10:33:45.25+03:00[Europe/Istanbul]',
            ),
          ),
        );
      expect(query.generate(options).sql).toStrictEqual(
        "select * from table1 where d = '2026-03-11'" +
          " and w = '2026-03-11 10:33:45.250'" +
          " and i = '2026-03-11 10:33:45.250+00:00'" +
          " and z = '2026-03-11 10:33:45.250+03:00'",
      );
    });

    it('should bind a Temporal parameter as text', () => {
      // A driver cannot bind a Temporal object, so the core turns it into the
      // text its type stands for even where the dialect adds nothing.
      const t = {
        [Symbol.toStringTag]: 'Temporal.PlainDateTime',
        toString: () => '2026-03-11T10:33:45.25',
      } as any;
      const result = Select()
        .from('table1')
        .where(Eq('dt', Param('p')))
        .generate(Object.assign({ params: { p: t } }, options));
      expect(result.sql).toStrictEqual('select * from table1 where dt = :p');
      expect(result.params.p).toStrictEqual('2026-03-11 10:33:45.250');
    });

    it('should reject a PlainDate whose text is not a date', () => {
      // The tag is all that identifies a Temporal value and any object can
      // carry it, so the text is checked before it reaches the literal.
      const t = {
        [Symbol.toStringTag]: 'Temporal.PlainDate',
        toString: () => "2015-01-01' or '1'='1",
      } as any;
      expect(() =>
        Select().from('table1').where(Eq('d', t)).generate(options),
      ).toThrow('is not an ISO-8601 date');
    });

    it('should reject a Temporal type with no date meaning', () => {
      const t = {
        [Symbol.toStringTag]: 'Temporal.PlainTime',
        toString: () => '10:33:45',
      } as any;
      expect(() =>
        Select().from('table1').where(Eq('t', t)).generate(options),
      ).toThrow('no SQL date or timestamp meaning');
    });

    it('should use null as params', () => {
      const query = Select()
        .from('table1')
        .where(Eq('id', Param('id')));
      const result = query.generate(
        Object.assign(
          {
            params: {
              id: null,
            },
          },
          options,
        ),
      );
      expect(result.sql).toStrictEqual('select * from table1 where id = :id');
      expect(result.params.id).toStrictEqual(null);
    });

    it('should validate when wrapping native objects to operators', () => {
      expect(() => Select().from('table1').where({ '#id=': 3 })).toThrow(
        'is not a valid',
      );
    });

    it('should validate when wrapping native objects to operators', () => {
      expect(() => Select().from('table1').where({ 'id non': 3 })).toThrow(
        'Unknown operator',
      );
    });
  });
});
