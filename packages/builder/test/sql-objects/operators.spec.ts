import { expect } from 'expect';
import {
  And,
  backslashEscapedStringToSQL,
  Between,
  Eq,
  Exists,
  Gt,
  Gte,
  ILike,
  In,
  Is,
  isIUpdate,
  IsNot,
  isNot,
  isUpdate,
  Like,
  Lt,
  Lte,
  Match,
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
  type SerializerExtension,
  SerializerRegistry,
  Update,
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
         dialect for that reason. This extension stands in for those dialects,
         which are not a dependency of this package; their own specs check the
         real output. */
      const ext: SerializerExtension = {
        dialect: 'backslash-test',
        serialize: (_ctx, type, o) => {
          if (type === SerializationType.STRING_VALUE && typeof o === 'string')
            return backslashEscapedStringToSQL(o);
        },
      };
      SerializerRegistry.register(ext);
      try {
        const query = Select()
          .from('table1')
          .where(Like('name', 'a%', { escape: '\\' }));
        expect(query.generate({ dialect: 'backslash-test' }).sql).toStrictEqual(
          "select * from table1 where name like 'a%' escape '\\\\'",
        );
        /* A dialect with no string hook keeps the standard single backslash. */
        expect(query.generate(options).sql).toStrictEqual(
          "select * from table1 where name like 'a%' escape '\\'",
        );
      } finally {
        SerializerRegistry.unRegister(ext);
      }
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

  /*
   * Regression tests for the 2026-12 builder fixes.
   */
  describe('builder:between bounds', () => {
    it('should not change the array the caller passed', () => {
      const bounds = [10];
      Between('id', bounds);
      NotBetween('id', bounds);
      expect(bounds).toStrictEqual([10]);
    });

    it('should throw TypeError for an empty array', () => {
      expect(() => Between('id', [])).toThrow(TypeError);
      expect(() => NotBetween('id', [])).toThrow(TypeError);
      expect(() => Select().from('t').where({ 'id btw': [] })).toThrow(
        TypeError,
      );
    });

    it('should write a Raw range once', () => {
      const query = Select()
        .from('table1')
        .where(Between('id', Raw('1 and 5')), NotBetween('a', Raw('2 and 3')));
      expect(query.generate(options).sql).toStrictEqual(
        'select * from table1 where id between 1 and 5 and a not between 2 and 3',
      );
    });

    it('should throw TypeError for another single element', () => {
      expect(() => Between('id', Param('p'))).toThrow(TypeError);
      expect(() => NotBetween('id', Select('a').from('t'))).toThrow(TypeError);
      expect(() =>
        Select()
          .from('table1')
          .where({ 'id btw': Param('p') }),
      ).toThrow(TypeError);
      expect(
        Select()
          .from('table1')
          .where(Between('id', Param('a'), Param('b')))
          .generate(options).sql,
      ).toStrictEqual('select * from table1 where id between :a and :b');
    });
  });

  describe('builder:left operand validation', () => {
    const ctors: [string, (left: string) => any][] = [
      ['Eq', l => Eq(l, 1)],
      ['Ne', l => Ne(l, 1)],
      ['Gt', l => Gt(l, 1)],
      ['Gte', l => Gte(l, 1)],
      ['Lt', l => Lt(l, 1)],
      ['Lte', l => Lte(l, 1)],
      ['Between', l => Between(l, 1, 2)],
      ['NotBetween', l => NotBetween(l, 1, 2)],
      ['In', l => In(l, [1])],
      ['NotIn', l => NotIn(l, [1])],
      ['Like', l => Like(l, 'a')],
      ['NotLike', l => NotLike(l, 'a')],
      ['ILike', l => ILike(l, 'a')],
      ['NotILike', l => NotILike(l, 'a')],
      ['Is', l => Is(l, null)],
      ['IsNot', l => IsNot(l, null)],
      ['Match', l => Match(l, 'a')],
    ];
    for (const [name, fn] of ctors) {
      it(`${name} should reject text after the column name`, () => {
        expect(() => fn('a b')).toThrow(TypeError);
        expect(() => fn('a; drop table t')).toThrow(TypeError);
        expect(() => fn('a[] x')).toThrow(TypeError);
        expect(() => fn('s.a[]')).not.toThrow();
      });
    }
  });

  describe('builder:empty patterns', () => {
    it('should write an empty-string pattern', () => {
      const query = Select()
        .from('table1')
        .where(Like('a', ''), Match('b', ''));
      expect(query.generate(options).sql).toStrictEqual(
        "select * from table1 where a like '' and b = ''",
      );
    });
  });

  describe('builder:nested object conditions', () => {
    it('should expand an operator object into the operator', () => {
      const query = Select()
        .from('table1')
        .where({ age: { gt: 18 } });
      expect(query.generate(options).sql).toStrictEqual(
        'select * from table1 where age > 18',
      );
    });

    it('should join several operators with and', () => {
      const query = Select()
        .from('table1')
        .where({ age: { '>': 18, '<': 65 }, name: { like: 'J%' } });
      expect(query.generate(options).sql).toStrictEqual(
        "select * from table1 where (age > 18 and age < 65) and name like 'J%'",
      );
    });

    it('should keep the group inside an or', () => {
      const query = Select()
        .from('table1')
        .where(Or({ age: { '>': 18, '<': 65 } }, { x: 1 }));
      expect(query.generate(options).sql).toStrictEqual(
        'select * from table1 where ((age > 18 and age < 65) or x = 1)',
      );
    });

    it('should accept every comparison name of OperatorsMap', () => {
      const query = Select()
        .from('table1')
        .where({
          'tags[]': { in: [1, 2] },
          b: { '!in': [3], btw: [1, 2] },
          c: { isNot: null },
        });
      expect(query.generate(options).sql).toStrictEqual(
        'select * from table1 where tags in (1,2)' +
          ' and (b not in (3) and b between 1 and 2) and c is not null',
      );
    });

    it('should compare with the object when no key is an operator', () => {
      const query = Select()
        .from('table1')
        .where({ data: { a: 1 } }, { empty: {} });
      expect(query.generate(options).sql).toStrictEqual(
        `select * from table1 where data = '{"a":1}' and empty = '{}'`,
      );
    });

    it('should throw TypeError when operator and other keys are mixed', () => {
      expect(() =>
        Select()
          .from('table1')
          .where({ data: { gt: 1, a: 2 } }),
      ).toThrow(/mixes operator names/);
    });

    it('should not treat a Date, Buffer, array or SQL element as an operator object', () => {
      const d = new Date(2017, 0, 15, 10, 30, 0, 0);
      const query = Select()
        .from('table1')
        .where({ d, b: [1, 2], r: Raw('x'), s: Select('id').from('t2') });
      expect(query.generate(options).sql).toStrictEqual(
        "select * from table1 where d = '2017-01-15 10:30:00' and b in (1,2)" +
          ' and r = x and s = (select id from t2)',
      );
      const buf = Buffer.from('ab');
      expect(() =>
        Select().from('table1').where({ buf }).generate(options),
      ).not.toThrow(TypeError);
    });

    it('should throw TypeError for a group or exists name', () => {
      for (const k of ['and', 'or', 'not', 'exists', '!exists', 'notExists'])
        expect(() =>
          Select()
            .from('table1')
            .where({ a: { [k]: 1 } }),
        ).toThrow(TypeError);
    });

    it('should keep comparing to an object when the operator is explicit', () => {
      const query = Select()
        .from('table1')
        .where({ 'data =': { a: 1 } });
      expect(query.generate(options).sql).toStrictEqual(
        `select * from table1 where data = '{"a":1}'`,
      );
    });
  });

  describe('builder:not and notExists keys', () => {
    const q = Select().from('table2');

    it('should accept notExists on its own', () => {
      const query = Select().from('table1').where({ notExists: q });
      expect(query.generate(options).sql).toStrictEqual(
        'select * from table1 where not exists (select * from table2)',
      );
    });

    it('should accept not on its own', () => {
      const query = Select()
        .from('table1')
        .where({ not: { a: 1, 'b >': 2 } }, { not: Eq('c', 3) });
      expect(query.generate(options).sql).toStrictEqual(
        'select * from table1 where not (a = 1 and b > 2) and not c = 3',
      );
    });

    it('should throw TypeError when one of them follows a column', () => {
      for (const k of ['x not', 'x exists', 'x !exists', 'x notExists'])
        expect(() =>
          Select()
            .from('table1')
            .where({ [k]: q }),
        ).toThrow(/takes no column/);
    });

    it('should throw TypeError when not gets a plain value', () => {
      expect(() => Select().from('table1').where({ not: 5 })).toThrow(
        TypeError,
      );
    });
  });

  describe('builder:type guards', () => {
    it('isNot should narrow to Not', () => {
      const v: unknown = Not(Eq('a', 1));
      expect(isNot(v) && v._expression).toBeTruthy();
    });

    it('isUpdate should detect an Update', () => {
      const u = Update('t', { a: 1 });
      expect(isUpdate(u)).toStrictEqual(true);
      expect(isUpdate(Select())).toStrictEqual(false);
      expect(isIUpdate(u)).toStrictEqual(true);
    });
  });
});
