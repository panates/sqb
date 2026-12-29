import {
  type DefaultSerializeFunction,
  isParam,
  OperatorType,
  SerializationType,
  SerializeContext,
  type SerializerExtension,
} from '@sqb/builder';

/* `[schema.]name`, each part a plain identifier or a double-quoted one. */
const ORACLE_SEQUENCE_NAME_PATTERN =
  /^(?:[A-Za-z][\w$#]*|"[^"]+")(?:\.(?:[A-Za-z][\w$#]*|"[^"]+"))?$/;

/**
 * Oracle reserved words (Oracle Database SQL Language Reference, "Oracle
 * SQL Reserved Words") that are not already covered by
 * {@link SerializeContext}'s base reserved-words list.
 */
const reservedWords = new Set([
  'comment',
  'dual',
  'access',
  'any',
  'audit',
  'char',
  'cluster',
  'column_value',
  'compress',
  'connect',
  'current',
  'date',
  'decimal',
  'exclusive',
  'exists',
  'file',
  'float',
  'grant',
  'identified',
  'immediate',
  'increment',
  'initial',
  'integer',
  'intersect',
  'level',
  'lock',
  'long',
  'maxextents',
  'minus',
  'mlslabel',
  'mode',
  'modify',
  'nested_table_id',
  'noaudit',
  'nocompress',
  'nowait',
  'number',
  'of',
  'offline',
  'online',
  'option',
  'pctfree',
  'prior',
  'public',
  'raw',
  'rename',
  'resource',
  'revoke',
  'row',
  'rowid',
  'rownum',
  'rows',
  'session',
  'set',
  'share',
  'size',
  'smallint',
  'start',
  'successful',
  'synonym',
  'sysdate',
  'trigger',
  'uid',
  'validate',
  'values',
  'varchar',
  'varchar2',
  'view',
  'whenever',
]);

/**
 * The Oracle constructor and format mask a date literal's own shape calls for:
 * a bare date, a date and time, one carrying milliseconds - which needs
 * TO_TIMESTAMP, since Oracle's DATE holds no fraction of a second - or one
 * carrying an offset, which needs TO_TIMESTAMP_TZ. Feeding a fraction or an
 * offset to a mask that has neither raises ORA-01858. The same rule serves a
 * literal and a bind placeholder, so the two cannot drift apart.
 */
function oracleDateForm(text: string): { fn: string; mask: string } {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text))
    return { fn: 'to_date', mask: 'yyyy-mm-dd' };
  const ff = text.includes('.') ? '.ff3' : '';
  if (/[+-]\d{2}:\d{2}$/.test(text))
    return {
      fn: 'to_timestamp_tz',
      mask: `yyyy-mm-dd hh24:mi:ss${ff}tzh:tzm`,
    };
  return ff
    ? { fn: 'to_timestamp', mask: `yyyy-mm-dd hh24:mi:ss${ff}` }
    : { fn: 'to_date', mask: 'yyyy-mm-dd hh24:mi:ss' };
}

/**
 * `@sqb/builder` {@link SerializerExtension} for Oracle Database, handling
 * the Oracle-specific quirks the base serializer can't cover: `/*+ ... *\/`
 * optimizer hints, version-dependent pagination (native `OFFSET`/`FETCH`
 * on 12c+, a `ROWNUM`-based rewrite on older versions), a `FROM`-less
 * `SELECT` needing `FROM dual`, date strings, `Date` and Temporal values
 * rendered through `TO_DATE`/`TO_TIMESTAMP`/`TO_TIMESTAMP_TZ` (the same
 * constructor and mask for a literal and a bound parameter), boolean-as-number
 * literals, array-valued parameters inlined as a list and equality/inequality
 * against an array rewritten as `IN`/`NOT IN`, `= NULL`/`<> NULL` rewritten
 * as `IS`/`IS NOT NULL`, and `LISTAGG`/sequence-getter syntax for
 * `@sqb/builder`'s portable string-aggregation and sequence-value SQL
 * elements.
 */
export class OracleSerializer implements SerializerExtension {
  dialect = 'oracle';
  reservedWords = reservedWords;

  /** Case-insensitive check against Oracle's {@link reservedWords} list. */
  isReservedWord(_: any, s: any) {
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
      case SerializationType.SELECT_QUERY_FROM:
        return this._serializeFrom(ctx, o, defFn);
      case SerializationType.COMPARISON_EXPRESSION:
        if (
          o.operatorType === OperatorType.iLike ||
          o.operatorType === OperatorType.notILike
        )
          return this._serializeILike(ctx, o, defFn);
        return this._serializeComparison(ctx, o, defFn);
      case SerializationType.STRING_VALUE:
        return this._serializeStringValue(ctx, o, defFn);
      case SerializationType.DATE_VALUE:
        return this._serializeDateValue(ctx, o, defFn);
      case SerializationType.BINARY_VALUE:
        return this._serializeBinaryValue(ctx, o);
      case SerializationType.BOOLEAN_VALUE:
        return this._serializeBooleanValue(ctx, o);
      case SerializationType.RETURNING_BLOCK:
        return this._serializeReturning();
      case SerializationType.STRINGAGG_STATEMENT:
        return this._serializeStringAGG(ctx, o, defFn);
      case SerializationType.SEQUENCE_GETTER_STATEMENT:
        return this._serializeSequenceGetter(ctx, o, defFn);
      case SerializationType.EXTERNAL_PARAMETER:
        return this._serializeParameter(ctx, o, defFn);
      default:
        break;
    }
  }

  /**
   * Writes bytes as `hextoraw('6162')`, a `RAW` that Oracle also converts
   * into a `BLOB` column. Oracle reads no `X'..'` literal. No bytes give
   * `hextoraw('')`, which Oracle stores as `NULL`, as it does an empty
   * string.
   */
  private _serializeBinaryValue(ctx: SerializeContext, o: Uint8Array): string {
    return "hextoraw('" + ctx.binaryToHex(o) + "')";
  }

  /**
   * Oracle has no `ILIKE`, so `ILike` / `NotILike` are written as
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
   * Injects any `/*+ ... *\/` optimizer hints declared on the query's
   * table references, then appends pagination for a `limit`/`offset`:
   * on Oracle 12c and later, native
   * `OFFSET ... ROWS FETCH NEXT ... ROWS ONLY` / `FETCH FIRST ... ROWS ONLY`;
   * on older versions (or when
   * `ctx.dialectVersion` isn't known), a `ROWNUM`-based subquery rewrite
   * instead, since those don't support the standard `OFFSET`/`FETCH`
   * syntax.
   */
  private _serializeSelect(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ) {
    if (o.query._tables) {
      let optimizerHint = '';
      for (const t of o.query._tables) {
        if (t._type === SerializationType.TABLE_NAME) {
          if (!t.optimizerHint?.length) continue;
          const s = t.optimizerHint?.map(x => x.hint).join('\n');
          optimizerHint +=
            '/*+ ' + s.replace(/:table/gi, t.alias || t.table) + ' */';
        }
      }
      o.optimizerHint = optimizerHint;
    }

    let out = defFn(ctx, o);
    const limit = o.limit || 0;
    const offset = Math.max(o.offset || 0, 0);

    if (limit || offset) {
      const majorVersion = ctx.dialectVersion
        ? parseInt(String(ctx.dialectVersion).split('.')[0], 10)
        : 0;
      if (majorVersion >= 12) {
        if (offset)
          out +=
            '\nOFFSET ' +
            offset +
            ' ROWS' +
            (limit ? ' FETCH NEXT ' + limit + ' ROWS ONLY' : '');
        else out += '\nFETCH FIRST ' + limit + ' ROWS ONLY';
      } else {
        if (offset || o.orderBy) {
          out =
            'select * from (\n\t' +
            'select /*+ first_rows(' +
            (limit || 100) +
            ') */ t.*, rownum row$number from (\n\t' +
            out +
            '\n\b' +
            ') t' +
            (limit ? ' where rownum <= ' + (limit + offset) : '') +
            '\n\b)';
          if (offset) out += ' where row$number >= ' + (offset + 1);
        } else {
          out = 'select * from (\n\t' + out + '\n\b) where rownum <= ' + limit;
        }
      }
    }
    return out;
  }

  /** Falls back to `FROM dual` when the query has no table references - Oracle, unlike most dialects, requires a `FROM` clause even for a table-less `SELECT`. */
  private _serializeFrom(
    ctx: SerializeContext,
    arr: any,
    defFn: DefaultSerializeFunction,
  ): string {
    return defFn(ctx, arr) || 'from dual';
  }

  /**
   * Rewrites two comparison shapes Oracle can't express directly:
   * - `=`/`<>` against an array-valued right-hand side - a bound parameter
   *   holding an array, or an array literal - is rewritten as
   *   `IN (...)`/`NOT IN (...)` (Oracle has no array binding, so an
   *   array-valued equality would otherwise serialize as a single,
   *   incorrect scalar comparison).
   * - `= null`/`<> null` (including an unbound `:param` that resolved to
   *   `null`) is rewritten as `IS NULL`/`IS NOT NULL`, since Oracle's
   *   `= NULL`/`<> NULL` never match rather than raising an error.
   */
  private _serializeComparison(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    /* An array reaches the right-hand side either as a bound parameter or, under
       `strictParams`, as a literal the base serializer has already replaced with
       a generated parameter - in which case `orgRight` is still the original
       array, so both shapes have to be checked. */
    const rightValue = isParam(o.orgRight)
      ? ctx.orgParams?.[o.orgRight._name]
      : o.orgRight;
    if (Array.isArray(rightValue)) {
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

  /**
   * Renders a `'yyyy-mm-dd'` string literal through `TO_DATE` and a
   * `'yyyy-mm-ddThh:mm:ss...'` (ISO-8601-with-`T`) string literal through
   * `TO_TIMESTAMP_TZ`, since Oracle has no implicit string-to-date/
   * timestamp conversion matching either format by default. Any other
   * string falls through to the base serializer.
   */
  private _serializeStringValue(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    if (typeof o === 'string') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(o)) return `to_date('${o}', 'yyyy-mm-dd')`;
      /* Anchored at both ends, so only digits and `-:.+TZ` can reach the
         literal; anything else falls through to `defFn`, which quotes and
         escapes it. The previous pattern anchored only the start, which let a
         string beginning with a date close the literal and carry its own SQL.
         The mask then has to match exactly what the value carries: `.ff` for a
         fraction of any precision, `tzh:tzm` only with an offset, and
         TO_TIMESTAMP rather than TO_TIMESTAMP_TZ without one. A fraction fed
         to a mask that has none raises ORA-01858. */
      const m = o.match(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/,
      );
      if (m) {
        const mask =
          'yyyy-mm-dd"T"hh24:mi:ss' +
          (m[1] ? '.ff' : '') +
          (m[2] ? 'tzh:tzm' : '');
        return m[2]
          ? `to_timestamp_tz('${o}','${mask}')`
          : `to_timestamp('${o}','${mask}')`;
      }
    }
    return defFn(ctx, o);
  }

  /**
   * Writes a `Date` or Temporal literal through the constructor its text
   * needs (see `oracleDateForm`): `to_date` for a bare date or a time without
   * a fraction, `to_timestamp(... .ff3)` with milliseconds, and
   * `to_timestamp_tz(... tzh:tzm)` when the text carries an offset (an
   * `Instant` or a `ZonedDateTime`; a `Date` never does).
   */
  private _serializeDateValue(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    const tag = ctx.temporalTag(o);
    const text = tag
      ? ctx.temporalToText(o, tag)
      : o instanceof Date
        ? ctx.dateToText(o)
        : undefined;
    if (text === undefined) return defFn(ctx, o);
    const { fn, mask } = oracleDateForm(text);
    return `${fn}('${text}', '${mask}')`;
  }

  /** Oracle has no native boolean type: renders as the numeric literals `1`/`0` (or `null`). */
  private _serializeBooleanValue(_ctx: SerializeContext, o: any): string {
    return o == null ? 'null' : o ? '1' : '0';
  }

  /** Renders `@sqb/builder`'s portable string-aggregation element as Oracle's `LISTAGG(...) WITHIN GROUP (...)`. The delimiter is written as an escaped string literal. */
  // noinspection JSUnusedLocalSymbols
  private _serializeStringAGG(
    ctx: SerializeContext,
    o: any,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    defFn: DefaultSerializeFunction,
  ): string {
    return (
      'listagg(' +
      o.field +
      ',' +
      ctx.anyToSQL(String(o.delimiter)) +
      ') within group (' +
      (o.orderBy ? o.orderBy : 'order by null') +
      ')' +
      (o.alias ? ' ' + o.alias : '')
    );
  }

  /**
   * Renders `@sqb/builder`'s portable sequence-value element as Oracle's
   * `SEQUENCE.NEXTVAL`/`SEQUENCE.CURRVAL` syntax.
   *
   * @throws TypeError If the sequence name is not a `[schema.]name` identifier, plain or in double quotes.
   */
  // noinspection JSUnusedLocalSymbols
  private _serializeSequenceGetter(
    ctx: SerializeContext,
    o: any,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    defFn: DefaultSerializeFunction,
  ): string {
    /* The name is an identifier here (`seq.nextval`), not a literal, so it
       cannot be quoted as a string: it must be a plain or double-quoted
       Oracle identifier, optionally schema-qualified. */
    const genName = String(o.genName);
    if (!ORACLE_SEQUENCE_NAME_PATTERN.test(genName))
      throw new TypeError(
        `"${genName}" is not a valid Oracle sequence name; use [schema.]name`,
      );
    return (
      genName +
      '.' +
      (o.next ? 'nextval' : 'currval') +
      (o.alias ? ' ' + o.alias : '')
    );
  }

  /**
   * Suppresses the base serializer's `RETURNING` clause entirely. Oracle's
   * own `RETURNING ... INTO` needs out-bind variables, so `@sqb/oracle`
   * emulates it instead, reading the row back with a follow-up `SELECT`.
   */
  private _serializeReturning(): string {
    return '';
  }

  /**
   * Rewrites two parameter shapes Oracle needs special handling for:
   * - An array-valued parameter is rewritten as an inline SQL list via
   *   {@link SerializeContext.anyToSQL}, since Oracle has no array
   *   parameter binding in any statement type. This applies to every query
   *   type: binding an array raises `ORA-01484`, so an `UPDATE`/`INSERT`
   *   needs the list inlined just as much as a `SELECT` does.
   * - A Temporal parameter, in any statement, is bound as its text and the
   *   placeholder is wrapped in the constructor that text needs (see
   *   `oracleDateForm`), since `oracledb` cannot bind a Temporal object.
   * - A `Date` parameter in a `SELECT`/`DELETE` is bound as its wall-time
   *   text (`dateToText`, milliseconds kept) and wrapped the same way:
   *   `to_date` or `to_timestamp(... .ff3)`. In other statements it goes to
   *   the driver unchanged.
   *
   * Any other parameter falls through to the base serializer's
   * placeholder.
   */
  private _serializeParameter(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    const v = ctx.params?.[o.name];
    /* Oracle rejects an array bound to any statement with ORA-01484, so an array
       is inlined whatever the query type is - not only for the SELECT/DELETE
       cases handled below. The value stays in `ctx.params` (the caller's own
       object) because the parameter is kept out of the result by returning
       before `defFn`, which is the only thing that records into
       `ctx.preparedParams`. */
    if (Array.isArray(v)) return ctx.anyToSQL(v);
    /* A Temporal object cannot be bound at all - oracledb answers NJS-044 - so
       it is bound as the text its own type stands for and the placeholder is
       wrapped in the constructor that text needs. Not limited to a SELECT or a
       DELETE, because there is no binding that would work otherwise. */
    const tag = ctx.temporalTag(v);
    if (tag) {
      const text = ctx.temporalToText(v, tag);
      const form = oracleDateForm(text);
      ctx.preparedParams = ctx.preparedParams || {};
      (ctx.preparedParams as Record<string, any>)[o.name] = text;
      return `${form.fn}(:${o.name}, '${form.mask}')`;
    }
    if (
      ctx.rootQuery._type === SerializationType.SELECT_QUERY ||
      ctx.rootQuery._type === SerializationType.DELETE_QUERY
    ) {
      if (v instanceof Date) {
        /* The same wall time and the same shape rule as a date literal, so a
           Date compared as a parameter and one inlined mean the same thing. The
           milliseconds used to be trimmed here, which left
           `col >= <Date ...:00.500Z>` true for a row holding ...:00.400. */
        const text = ctx.dateToText(v);
        const form = oracleDateForm(text);
        ctx.preparedParams = ctx.preparedParams || {};
        (ctx.preparedParams as Record<string, any>)[o.name] = text;
        return `${form.fn}(:${o.name}, '${form.mask}')`;
      }
    }
    return defFn(ctx, o);
  }
}
