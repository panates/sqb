/**
 * The kind of a {@link Join}. Pass it to {@link Join}, or use the join
 * builder of the kind, such as {@link InnerJoin}.
 */
export enum JoinType {
  /** `inner join`, created by {@link InnerJoin}. */
  INNER = 'inner',
  /** `left join`, created by {@link LeftJoin}. */
  LEFT = 'left',
  /** `left outer join`, created by {@link LeftOuterJoin}. */
  LEFT_OUTER = 'left outer',
  /** `right join`, created by {@link RightJoin}. */
  RIGHT = 'right',
  /** `right outer join`, created by {@link RightOuterJoin}. */
  RIGHT_OUTER = 'right outer',
  /** `outer join`, created by {@link OuterJoin}. */
  OUTER = 'outer',
  /** `full outer join`, created by {@link FullOuterJoin}. */
  FULL_OUTER = 'full outer',
  /** `cross join`, created by {@link CrossJoin}. */
  CROSS = 'cross',
}

/**
 * The kind of SQL part being written. Every element passes one of these to
 * {@link SerializeContext.serialize}, and every element's `_type` is one.
 *
 * A {@link SerializerExtension} or a query's `'serialize'` listener checks
 * the type to replace how one part is written, such as
 * `SELECT_QUERY_COLUMNS`, without replacing the whole query. Mostly of
 * interest to dialect authors.
 */
export enum SerializationType {
  /** A whole {@link Select} query. */
  SELECT_QUERY = 'select_query',
  /** The column list of a `Select`. */
  SELECT_QUERY_COLUMNS = 'select_query.columns',
  /** The `FROM` clause of a `Select`. */
  SELECT_QUERY_FROM = 'select_query.from',
  /** The joins of a `Select`. */
  SELECT_QUERY_JOIN = 'select_query.join',
  /** The `GROUP BY` clause of a `Select`. */
  SELECT_QUERY_GROUPBY = 'select_query.groupby',
  /** The `ORDER BY` clause of a `Select` or of a {@link StringAgg}. */
  SELECT_QUERY_ORDERBY = 'select_query.orderby',
  /** A whole {@link Insert} query. */
  INSERT_QUERY = 'insert_query',
  /** The column list of an `Insert`. */
  INSERT_QUERY_COLUMNS = 'insert_query.columns',
  /** The `VALUES` list of an `Insert`. */
  INSERT_QUERY_VALUES = 'insert_query.values',
  /** A whole {@link Update} query. */
  UPDATE_QUERY = 'update_query',
  /** The `SET` list of an `Update`. */
  UPDATE_QUERY_VALUES = 'update_query.values',
  /** A whole {@link Delete} query. */
  DELETE_QUERY = 'delete_query',
  /** A whole {@link Union} query. */
  UNION_QUERY = 'union_query',
  /** A {@link Field} column reference. */
  FIELD_NAME = 'field_name',
  /** A {@link GroupColumn}. */
  GROUP_COLUMN = 'group_column',
  /** An {@link OrderColumn}. */
  ORDER_COLUMN = 'order_column',
  /** An {@link OrderExpression}. */
  ORDER_EXPRESSION = 'order_expression',
  /** A {@link ReturningColumn}. */
  RETURNING_COLUMN = 'returning_column',
  /** A {@link TableName}. */
  TABLE_NAME = 'table_name',
  /** A {@link Join} clause. */
  JOIN = 'join',
  /** The `ON` conditions of a join. */
  JOIN_CONDITIONS = 'join_conditions',
  /** A {@link Raw} fragment. */
  RAW = 'raw',
  /** A {@link Case} expression. */
  CASE_STATEMENT = 'case_expression',
  /** A {@link Coalesce} expression. */
  COALESCE_STATEMENT = 'coalesce_expression',
  /** A {@link Lower} expression. */
  LOWER_STATEMENT = 'lower_expression',
  /** An {@link Upper} expression. */
  UPPER_STATEMENT = 'upper_expression',
  /** A {@link Max} aggregate. */
  MAX_STATEMENT = 'max_expression',
  /** A {@link Min} aggregate. */
  MIN_STATEMENT = 'min_expression',
  /** A {@link Count} expression. */
  COUNT_STATEMENT = 'count_expression',
  /** The `WHERE` clause of a `Select`, `Update` or `Delete`. */
  CONDITIONS_BLOCK = 'conditions_block',
  /** A comparison: a {@link CompOperator} such as `Eq`, `In` or `Like`. */
  COMPARISON_EXPRESSION = 'comparison_expression',
  /** A group of conditions: {@link And} or {@link Or}. */
  LOGICAL_EXPRESSION = 'logical_expression',
  /** A {@link Not} negation. */
  NEGATIVE_EXPRESSION = 'negative_expression',
  /** The `RETURNING` clause of an `Insert` or `Update`. */
  RETURNING_BLOCK = 'returning_block',
  /** A `Date` or Temporal value written as a literal. */
  DATE_VALUE = 'date_value',
  /** A string written as a literal. Objects are written as JSON strings through this type too. */
  STRING_VALUE = 'string_value',
  /** A `Buffer` or another `Uint8Array` written as a binary literal. */
  BINARY_VALUE = 'binary_value',
  /** A boolean written as a literal. */
  BOOLEAN_VALUE = 'boolean_value',
  /** A number written as a literal. */
  NUMBER_VALUE = 'number_value',
  /** A {@link Param} bind parameter. */
  EXTERNAL_PARAMETER = 'external_parameter',
  /** An array written as a list of literals. */
  ARRAY = 'array',
  /** A {@link Sequence} value. */
  SEQUENCE_GETTER_STATEMENT = 'sequence_getter_statement',
  /** A {@link StringAgg} aggregate. */
  STRINGAGG_STATEMENT = 'String_agg_statement',
}

/**
 * Tells which operator an {@link Operator} element is, for example to tell
 * an {@link Eq} from a {@link Ne}. Serializer extensions receive it as
 * `operatorType` with every `COMPARISON_EXPRESSION`.
 *
 * The values are not the keys of plain-object conditions; those are listed
 * in {@link OperatorsMap}.
 */
export enum OperatorType {
  /** Set by {@link And}. */
  and = 'and',
  /** Set by {@link Or}. */
  or = 'or',
  /** Set by {@link Eq}. */
  eq = 'eq',
  /** Set by {@link Ne}. */
  ne = 'ne',
  /** Set by {@link Gt}. */
  gt = 'gt',
  /** Set by {@link Gte}. */
  gte = 'gte',
  /** Set by {@link Lt}. */
  lt = 'lt',
  /** Set by {@link Lte}. */
  lte = 'lte',
  /** Set by {@link Between}. */
  between = 'between',
  /** Set by {@link NotBetween}. */
  notBetween = 'notBetween',
  /** Set by {@link In}. */
  in = 'in',
  /** Set by {@link NotIn}. */
  notIn = 'notIn',
  /** Set by {@link Like}. */
  like = 'like',
  /** Set by {@link NotLike}. */
  notLike = 'notLike',
  /** Set by {@link ILike}. */
  iLike = 'iLike',
  /** Set by {@link NotILike}. */
  notILike = 'notILike',
  /** Set by {@link Is}. */
  is = 'is',
  /** Set by {@link IsNot}. */
  isNot = 'isNot',
  /** Set by {@link Exists}. */
  exists = 'exists',
  /** Set by {@link NotExists}. */
  notExists = 'notExists',
  /** Set by {@link Not}. */
  not = 'not',
  /** Set by {@link Match}. */
  match = 'match',
}

/**
 * Data type hint of a {@link Field} or a {@link Param}. The builder does not
 * check or convert values against it. It is passed on, for example in
 * `GenerateResult.paramOptions`, so that a dialect or a driver can bind a
 * value with the right native type.
 */
export enum DataType {
  /** Boolean. */
  BOOL = 'BOOL',
  /** Fixed-length string. */
  CHAR = 'CHAR',
  /** Variable-length string. */
  VARCHAR = 'VARCHAR',
  /** Small integer. */
  SMALLINT = 'SMALLINT',
  /** Integer. */
  INTEGER = 'INTEGER',
  /** Big integer. */
  BIGINT = 'BIGINT',
  /** Single-precision floating-point number. */
  FLOAT = 'FLOAT',
  /** Double-precision floating-point number. */
  DOUBLE = 'DOUBLE',
  /** Number of any kind, such as `NUMERIC` or Oracle `NUMBER`. */
  NUMBER = 'NUMBER',
  /** Date without a time of day. */
  DATE = 'DATE',
  /** Date and time, without a time zone. */
  TIMESTAMP = 'TIMESTAMP',
  /** Date and time, with a time zone. */
  TIMESTAMPTZ = 'TIMESTAMPTZ',
  /** Time of day. */
  TIME = 'TIME',
  /** Binary data. */
  BINARY = 'BINARY',
  /** Long text. */
  TEXT = 'TEXT',
  /** UUID. */
  GUID = 'GUID',
  /** JSON document. */
  JSON = 'JSON',
}
