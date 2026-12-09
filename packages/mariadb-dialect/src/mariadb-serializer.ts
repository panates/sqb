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
 * MariaDB reserved words that must be quoted when used as a bare identifier.
 * MariaDB shares almost its entire reserved-word list with MySQL
 * (https://dev.mysql.com/doc/refman/8.0/en/keywords.html), so this list
 * mirrors `@sqb/mysql-dialect`'s, plus a supplemental set of words MariaDB
 * reserves on top of that
 * (https://mariadb.com/kb/en/reserved-words/#mariadb-keywords-not-reserved-by-mysql).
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
  // MariaDB-only additions on top of the MySQL keyword set
  'current_role',
  'delete_domain_id',
  'do_domain_ids',
  'general',
  'ignore_domain_ids',
  'ignore_server_ids',
  'intersect',
  'master_heartbeat_period',
  'master_ssl_verify_server_cert',
  'offset',
  'page_checksum',
  'parse_vcol_expr',
  'position',
  'returning',
  'rownum',
  'slow',
  'stats_auto_recalc',
  'stats_persistent',
  'stats_sample_pages',
]);

/**
 * `@sqb/builder` dialect extension producing MariaDB-correct SQL:
 * `LIMIT`/`OFFSET` clause syntax, `IS`/`IS NOT`/`IN`/`NOT IN` rewriting for
 * `NULL`/array-valued comparisons, `0`/`1` boolean literals, `RETURNING`
 * emulation on `UPDATE` (unsupported natively), and the MariaDB reserved
 * word list. Registered automatically as a side effect of importing this
 * package - see `index.ts`.
 */
export class MariadbSerializer implements SerializerExtension {
  dialect = 'mariadb';
  reservedWords = reservedWords;

  /** Checks `s` (case-insensitively) against the MariaDB {@link reservedWords} list. */
  isReservedWord(_: any, s: any): boolean {
    return s && typeof s === 'string' && reservedWords.has(s.toLowerCase());
  }

  /** Dispatches each fragment type this extension overrides to its dedicated `_serialize*` method; everything else falls through to `@sqb/builder`'s default. */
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
      case SerializationType.EXTERNAL_PARAMETER:
        return this._serializeParameter(ctx, o, defFn);
      case SerializationType.RETURNING_BLOCK:
        return this._serializeReturning(ctx, o, defFn);
      default:
        return undefined;
    }
  }

  /**
   * MariaDB has no `ILIKE`, so `ILike` / `NotILike` are written as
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
   * Strips the `RETURNING` clause from an `UPDATE` (unsupported by
   * MariaDB), leaving `Insert`/`Delete`'s native support untouched - see
   * the inline comment for how the adapter is expected to compensate.
   */
  private _serializeReturning(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    // MariaDB (10.5+) natively supports RETURNING on INSERT and DELETE, but
    // NOT on UPDATE (verified against 11.8) - strip it there so the adapter
    // can emulate it with a follow-up SELECT, same as @sqb/mysql-dialect
    // does for every statement type.
    if (ctx.rootQuery._type === SerializationType.UPDATE_QUERY) return '';
    return defFn(ctx, o);
  }

  /**
   * Appends MariaDB's `LIMIT`/`OFFSET` clause syntax. An offset with no
   * limit needs a `LIMIT` anyway (MariaDB has no bare `OFFSET`), so it's
   * given the maximum representable `BIGINT UNSIGNED` value as a
   * practically-unlimited limit.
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
   * Rewrites a comparison whose right-hand side resolves to an array value
   * from `eq`/`ne` into `in`/`not in` (MariaDB's `=`/`!=` don't accept an
   * array operand), and a comparison against a `null` value from `eq`/`ne`
   * into `is`/`is not` (`= NULL` is never true in SQL, even for a `NULL`
   * value) - stripping the now-unused bind parameter in the latter case.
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

  /** Serializes a boolean as MariaDB's `1`/`0` literals (it has no native boolean type). */
  private _serializeBooleanValue(_ctx: SerializeContext, o: any): string {
    return o == null ? 'null' : o ? '1' : '0';
  }

  /**
   * Detects an ISO-8601 datetime string (as opposed to a plain
   * `'yyyy-mm-dd'` date, which MariaDB accepts as-is) and reformats it via
   * `dateToSQL` - see the inline comment for why.
   *
   * Every other string is quoted by {@link backslashEscapedStringToSQL}
   * rather than by the base serializer, because MariaDB reads a backslash
   * inside a string literal as an escape character and the base serializer
   * only doubles the quote (GHSA-3gqm-vr8f-497q). `defFn` is deliberately
   * not called for a string.
   */
  private _serializeStringValue(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    // MariaDB accepts 'yyyy-mm-dd' literals as-is for DATE columns, but
    // datetime strings carrying a timezone offset (e.g. from JSON test
    // fixtures) must be normalized to 'yyyy-mm-dd hh:mm:ss' first.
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
   * Expands a parameter whose value is a non-empty array into a parenthesised
   * list of one placeholder per element - `(:names_1, :names_2)` - via
   * {@link expandArrayParam}, which binds every element. Any other parameter
   * falls through to the base serializer's placeholder.
   *
   * MariaDB has no array parameter binding: the driver binds an array as a
   * single value, so `in (:names)` with a list matches nothing (measured: 0
   * rows). A list therefore cannot stay one placeholder, and it used to be
   * written into the SQL text by `ctx.anyToSQL(v)` instead - which is how
   * GHSA-3gqm-vr8f-497q happened. The base literal escaper doubles `'` and
   * leaves `\` alone, and MariaDB reads `\` inside a string as an escape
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
