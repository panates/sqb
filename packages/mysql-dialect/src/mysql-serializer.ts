import {
  backslashEscapedStringToSQL,
  type DefaultSerializeFunction,
  expandArrayParam,
  isParam,
  OperatorType,
  SerializationType,
  SerializeContext,
  type SerializerExtension,
} from '@sqb/builder';

/**
 * MySQL reserved words (https://dev.mysql.com/doc/refman/8.0/en/keywords.html)
 * that are not already covered by {@link SerializeContext}'s base
 * reserved-words list.
 */
const reservedWords = new Set([
  'accessible',
  'analyze',
  'asensitive',
  'before',
  'bigint',
  'binary',
  'blob',
  'both',
  'call',
  'change',
  'char',
  'character',
  'collate',
  'condition',
  'continue',
  'convert',
  'cross',
  'cume_dist',
  'current_date',
  'current_time',
  'current_timestamp',
  'current_user',
  'cursor',
  'database',
  'databases',
  'day_hour',
  'day_microsecond',
  'day_minute',
  'day_second',
  'dec',
  'decimal',
  'declare',
  'delayed',
  'dense_rank',
  'describe',
  'deterministic',
  'distinctrow',
  'div',
  'double',
  'dual',
  'each',
  'elseif',
  'empty',
  'enclosed',
  'escaped',
  'except',
  'exists',
  'exit',
  'explain',
  'false',
  'fetch',
  'first_value',
  'float',
  'float4',
  'float8',
  'force',
  'fulltext',
  'generated',
  'get',
  'grant',
  'grouping',
  'groups',
  'high_priority',
  'hour_microsecond',
  'hour_minute',
  'hour_second',
  'if',
  'ignore',
  'infile',
  'inout',
  'insensitive',
  'int',
  'int1',
  'int2',
  'int3',
  'int4',
  'int8',
  'integer',
  'interval',
  'iterate',
  'json_table',
  'keys',
  'kill',
  'lag',
  'last_value',
  'lateral',
  'lead',
  'leading',
  'leave',
  'limit',
  'linear',
  'lines',
  'load',
  'localtime',
  'localtimestamp',
  'lock',
  'long',
  'longblob',
  'longtext',
  'loop',
  'low_priority',
  'master_bind',
  'match',
  'maxvalue',
  'mediumblob',
  'mediumint',
  'mediumtext',
  'middleint',
  'minute_microsecond',
  'minute_second',
  'mod',
  'modifies',
  'natural',
  'no_write_to_binlog',
  'nth_value',
  'ntile',
  'numeric',
  'of',
  'optimize',
  'optimizer_costs',
  'option',
  'optionally',
  'out',
  'outfile',
  'over',
  'partition',
  'percent_rank',
  'precision',
  'procedure',
  'purge',
  'range',
  'rank',
  'read',
  'reads',
  'read_write',
  'real',
  'recursive',
  'regexp',
  'release',
  'rename',
  'repeat',
  'replace',
  'require',
  'resignal',
  'restrict',
  'return',
  'revoke',
  'rlike',
  'row',
  'row_number',
  'rows',
  'schemas',
  'second_microsecond',
  'sensitive',
  'separator',
  'set',
  'show',
  'signal',
  'smallint',
  'spatial',
  'specific',
  'sql',
  'sqlexception',
  'sqlstate',
  'sqlwarning',
  'sql_big_result',
  'sql_calc_found_rows',
  'sql_small_result',
  'ssl',
  'starting',
  'stored',
  'straight_join',
  'system',
  'terminated',
  'tinyblob',
  'tinyint',
  'tinytext',
  'trailing',
  'trigger',
  'true',
  'undo',
  'unlock',
  'unsigned',
  'usage',
  'use',
  'using',
  'utc_date',
  'utc_time',
  'utc_timestamp',
  'values',
  'varbinary',
  'varchar',
  'varcharacter',
  'varying',
  'virtual',
  'while',
  'window',
  'write',
  'xor',
  'year_month',
  'zerofill',
]);

/**
 * `@sqb/builder` {@link SerializerExtension} for MySQL, handling the
 * MySQL-specific quirks the base serializer can't cover: `LIMIT`/`OFFSET`
 * pagination (including MySQL's "max unsigned bigint" `LIMIT` trick for an
 * offset-only query), boolean-as-integer literals, array-valued
 * equality/inequality parameters rewritten as `IN`/`NOT IN`,
 * `= NULL`/`<> NULL` rewritten as `IS`/`IS NOT NULL`, and ISO-8601 datetime
 * string literals normalized before being sent as-is.
 */
export class MysqlSerializer implements SerializerExtension {
  dialect = 'mysql';
  reservedWords = reservedWords;

  /** Case-insensitive check against MySQL's {@link reservedWords} list. */
  isReservedWord(_: any, s: any): boolean {
    return s && typeof s === 'string' && reservedWords.has(s.toLowerCase());
  }

  /** Dispatches to the dialect-specific serializer for each SQL element type this extension overrides, falling through to `defFn` (the base serializer) for everything else. */
  serialize(
    ctx: SerializeContext,
    type: SerializationType | string,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string | undefined {
    switch (type as any) {
      case SerializationType.SELECT_QUERY:
        return this._serializeSelect(ctx, o, defFn);
      case SerializationType.COMPARISON_EXPRESSION:
        if (
          o.operatorType === OperatorType.iLike ||
          o.operatorType === OperatorType.notILike
        )
          return this._serializeILike(ctx, o, defFn);
        return this._serializeComparison(ctx, o, defFn);
      case SerializationType.BOOLEAN_VALUE:
        return this._serializeBooleanValue(ctx, o);
      case SerializationType.STRING_VALUE:
        return this._serializeStringValue(ctx, o, defFn);
      case SerializationType.RETURNING_BLOCK:
        return this._serializeReturning();
      case SerializationType.EXTERNAL_PARAMETER:
        return this._serializeParameter(ctx, o, defFn);
      default:
        return undefined;
    }
  }

  /**
   * MySQL has no `ILIKE`, so `ILike` / `NotILike` are written as
   * `lower(left) like lower(right)` / `lower(left) not like lower(right)`.
   * `defFn` is the `Like` operator's own serializer, so an `escape` clause is
   * still appended.
   */
  private _serializeILike(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    return defFn(ctx, {
      ...o,
      left: { ...o.left, expression: 'lower(' + o.left.expression + ')' },
      right: { ...o.right, expression: 'lower(' + o.right.expression + ')' },
      symbol: o.operatorType === OperatorType.notILike ? 'not like' : 'like',
    });
  }

  /**
   * Appends MySQL's `LIMIT`/`OFFSET` pagination clause when the query has a
   * `limit`/`offset`. MySQL has no bare `OFFSET` without a `LIMIT`, so an
   * offset-only query is given the maximum unsigned `BIGINT` value
   * (`18446744073709551615`) as its `LIMIT` - the documented MySQL idiom
   * for "no real limit".
   */
  private _serializeSelect(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    let out = defFn(ctx, o);
    const limit = o.limit || 0;
    const offset = Math.max(o.offset || 0, 0);
    if (limit) out += '\nLIMIT ' + limit;
    if (offset)
      out +=
        (!limit ? '\nLIMIT 18446744073709551615 ' : ' ') + 'OFFSET ' + offset;
    return out;
  }

  /**
   * Rewrites two comparison shapes MySQL can't express directly:
   * - `= :param`/`<> :param` where the bound parameter turns out to hold
   *   an array is rewritten as `IN (...)`/`NOT IN (...)` (MySQL has no
   *   array binding, so an array-valued equality would otherwise
   *   serialize as a single, incorrect scalar comparison).
   * - `= null`/`<> null` (including an unbound `:param` that resolved to
   *   `null`) is rewritten as `IS NULL`/`IS NOT NULL`, since MySQL's
   *   `= NULL`/`<> NULL` never match (per SQL's three-valued-logic
   *   semantics for `NULL`) rather than raising an error.
   */
  private _serializeComparison(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    if (isParam(o.orgRight)) {
      const n = o.orgRight._name;
      const v = ctx.orgParams?.[n];
      if (Array.isArray(v)) {
        o.right.isParam = false;
        if (o.operatorType === 'eq')
          return defFn(ctx, {
            ...o,
            operatorType: OperatorType.in,
            symbol: 'in',
          });
        if (o.operatorType === 'ne')
          return defFn(ctx, {
            ...o,
            operatorType: OperatorType.notIn,
            symbol: 'not in',
          });
      }
    }

    if (
      (o.right?.expression && o.right?.expression === 'null') ||
      (o.right &&
        o.right?.value == null &&
        (!o.right.expression || o.right.expression.startsWith(':')))
    ) {
      if (o.right.expression?.startsWith(':')) {
        const s = o.right.expression.substring(1);
        if (ctx.params) delete ctx.params[s];
        if (ctx.preparedParams) delete ctx.preparedParams[s];
        if (ctx.paramOptions) delete ctx.paramOptions[s];
        o.right.expression = 'null';
        o.right.isParam = false;
      }
      if (o.operatorType === 'eq')
        return defFn(ctx, {
          ...o,
          operatorType: OperatorType.is,
          symbol: 'is',
        });
      if (o.operatorType === 'ne')
        return defFn(ctx, {
          ...o,
          operatorType: OperatorType.isNot,
          symbol: 'is not',
        });
    }
    return defFn(ctx, o);
  }

  /** MySQL has no native boolean type: renders as the integer literals `1`/`0` (or `null`). */
  private _serializeBooleanValue(_ctx: SerializeContext, o: any): string {
    return o == null ? 'null' : o ? '1' : '0';
  }

  /**
   * Normalizes an ISO-8601 string carrying a `T` date/time separator (e.g.
   * from JSON test fixtures) into MySQL's `'yyyy-mm-dd hh:mm:ss'` literal
   * via {@link SerializeContext.dateToSQL}. A plain `'yyyy-mm-dd'` date
   * string (no `T`) is accepted by MySQL as-is.
   *
   * Every other string is quoted by {@link backslashEscapedStringToSQL}
   * rather than by the base serializer, because MySQL reads a backslash
   * inside a string literal as an escape character and the base serializer
   * only doubles the quote (GHSA-3gqm-vr8f-497q). `defFn` is deliberately
   * not called for a string.
   */
  private _serializeStringValue(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    if (typeof o === 'string') {
      if (/^\d{4}-\d{2}-\d{2}T/.test(o)) {
        const d = new Date(o);
        if (!isNaN(d.getTime())) return ctx.dateToSQL(d);
      }
      return backslashEscapedStringToSQL(o);
    }
    return defFn(ctx, o);
  }

  /**
   * Suppresses the base serializer's `RETURNING` clause entirely. MySQL
   * has no `RETURNING` support at all, so any inserted/deleted rows must
   * instead be read back at the connection layer (see `@sqb/mysql`).
   */
  private _serializeReturning(): string {
    return '';
  }

  /**
   * Expands a parameter whose value is a non-empty array into a parenthesised
   * list of one placeholder per element - `(:names_1, :names_2)` - via
   * {@link expandArrayParam}, which binds every element. Any other parameter
   * falls through to the base serializer's placeholder.
   *
   * MySQL has no array parameter binding: the driver binds an array as a
   * single value, so `in (:names)` with a list matches nothing (measured: 0
   * rows). A list therefore cannot stay one placeholder, and it used to be
   * written into the SQL text by `ctx.anyToSQL(v)` instead - which is how
   * GHSA-3gqm-vr8f-497q happened. The base literal escaper doubles `'` and
   * leaves `\` alone, and MySQL reads `\` inside a string as an escape
   * unless `NO_BACKSLASH_ESCAPES` is in `sql_mode`, which by default it is
   * not. An element ending in a backslash closed its own literal and the
   * rest of it ran as SQL. Expanding instead of inlining keeps every element
   * a bind value, so none of it is ever SQL.
   *
   * What must not be expanded is an array *value* - `Insert('t', { a: [1, 2] })`
   * for an array or JSON column - which the driver binds whole. This hook sees
   * both, so it expands only while a comparison's right-hand operand is being
   * serialized ({@link SerializeContext.inComparisonOperand}). That is what
   * "compared against a list" means and the only place a list can become
   * `IN (...)`.
   *
   * It used to test the query type instead, admitting only SELECT and DELETE.
   * That kept values safe by accident rather than on purpose, and it is why an
   * UPDATE whose WHERE held a list emitted `in :names`, which the server
   * rejects.
   */
  private _serializeParameter(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    if (ctx.inComparisonOperand) {
      const v = ctx.params?.[o.name];
      if (Array.isArray(v)) {
        if (v.length) return expandArrayParam(ctx, o, v);
        /* An empty list keeps exactly the behaviour it had: `anyToSQL` writes
           `()`, which the server rejects. There is no value in it to inject,
           so a security fix is not the place to give it new semantics. */
        delete ctx.params?.[o.name];
        return ctx.anyToSQL(v);
      }
    }
    return defFn(ctx, o);
  }
}
