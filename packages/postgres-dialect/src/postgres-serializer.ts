import {
  type DefaultSerializeFunction,
  OperatorType,
  SerializationType,
  SerializeContext,
  type SerializerExtension,
  utcOffsetText,
} from '@sqb/builder';

/**
 * PostgreSQL "reserved" and "reserved (can be function or type)" keywords
 * (https://www.postgresql.org/docs/current/sql-keywords-appendix.html)
 * that are not already covered by {@link SerializeContext}'s base
 * reserved-words list. Keywords common to all SQL dialects (`case`,
 * `check`, `union`, ...) live in `SerializeContext.reservedWords` instead
 * of being duplicated here.
 */
const reservedWords = new Set([
  'analyse',
  'analyze',
  'any',
  'array',
  'asymmetric',
  'binary',
  'both',
  'collate',
  'collation',
  'comment',
  'concurrently',
  'cross',
  'current_catalog',
  'current_date',
  'current_role',
  'current_schema',
  'current_time',
  'current_timestamp',
  'current_user',
  'deferrable',
  'do',
  'except',
  'false',
  'fetch',
  'freeze',
  'grant',
  'initially',
  'intersect',
  'isnull',
  'lateral',
  'leading',
  'limit',
  'localtime',
  'localtimestamp',
  'natural',
  'notnull',
  'offset',
  'only',
  'overlaps',
  'placing',
  'returning',
  'session_user',
  'similar',
  'some',
  'symmetric',
  'system_user',
  'tablesample',
  'trailing',
  'true',
  'using',
  'variadic',
  'verbose',
  'window',
]);

/**
 * `@sqb/builder` {@link SerializerExtension} for PostgreSQL, handling the
 * PostgreSQL-specific quirks the base serializer can't cover: `LIMIT`/
 * `OFFSET` pagination, `= NULL`/`<> NULL` rewritten as `IS`/`IS NOT NULL`
 * (removing the now-unused positional parameter), `IN`/`NOT IN` against a
 * PostgreSQL array column rewritten as `= ANY(...)`/`!= ALL(...)` or the
 * `&&` overlap operator, `MATCH` rewritten as full-text search via `@@`/
 * `plainto_tsquery`, and PostgreSQL's positional `$1, $2, ...` parameter
 * placeholders (rather than named binds).
 */
export class PostgresSerializer implements SerializerExtension {
  dialect = 'postgres';
  reservedWords = reservedWords;

  /** Case-insensitive check against PostgreSQL's {@link reservedWords} list. */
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
        return this._serializeComparison(ctx, o, defFn);
      case SerializationType.DATE_VALUE:
        return this._serializeDateValue(ctx, o, defFn);
      case SerializationType.BINARY_VALUE:
        return this._serializeBinaryValue(ctx, o);
      case SerializationType.EXTERNAL_PARAMETER:
        return this._serializeParameter(ctx, o, defFn);
      default:
        return undefined;
    }
  }

  /**
   * Writes bytes as `decode('6162', 'hex')`, a `bytea`. PostgreSQL reads the
   * standard `X'6162'` as a bit string, and the `'\x6162'` text form depends
   * on `standard_conforming_strings`; `decode` reads the same whatever the
   * session's settings.
   */
  private _serializeBinaryValue(ctx: SerializeContext, o: Uint8Array): string {
    return "decode('" + ctx.binaryToHex(o) + "', 'hex')";
  }

  /** Appends PostgreSQL's `LIMIT`/`OFFSET` pagination clause when the query has a `limit`/`offset` - both are supported independently, so unlike some other dialects no extra rewriting is needed for an offset-only query. */
  private _serializeSelect(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    let out = defFn(ctx, o);
    const limit = o.limit || 0;
    const offset = Math.max(o.offset || 0, 0);
    if (limit) out += '\nLIMIT ' + limit;
    if (offset) out += (!limit ? '\n' : ' ') + 'OFFSET ' + offset;
    return out;
  }

  /**
   * Rewrites several comparison shapes PostgreSQL needs special handling
   * for:
   * - `= null`/`<> null` (including an unbound `$n` positional placeholder
   *   that resolved to `null`) is rewritten as `IS NULL`/`IS NOT NULL`;
   *   the now-unused positional parameter, the last one pushed, is removed
   *   from `ctx.preparedParams`/`ctx.paramOptions`.
   * - A scalar value bound to a param flagged `isArray` (an array-typed
   *   column compared against a single value) is wrapped in a one-element
   *   array first, since PostgreSQL array columns need an actual array
   *   bind even for a single value.
   * - `IN`/`NOT IN` against a PostgreSQL array is rewritten: array column
   *   vs. a scalar param becomes `= ANY(...)`/`!= ALL(...)` (either side,
   *   whichever is the array); array column vs. an array param becomes
   *   the `&&` overlap operator instead (with the array side negated via
   *   a leading `not` for `NOT IN`) - PostgreSQL has no direct `IN`
   *   syntax against an array type.
   * - `MATCH` is rewritten to full-text search via the `@@` operator and
   *   `plainto_tsquery(config, ...)`, `config` coming from the operator's
   *   custom args (defaulting to the `'simple'` text search
   *   configuration). An object as custom args throws a `TypeError`.
   *
   * @throws TypeError If a `Match` has an object as its third argument.
   */
  private _serializeComparison(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    if (o.right) {
      if (
        (o.right.expression && o.right?.expression === 'null') ||
        (o.right.value == null &&
          (!o.right.expression || o.right.expression.startsWith('$')))
      ) {
        if (o.right.expression?.startsWith('$')) {
          // The right operand was serialized just before this comparison, so
          // its parameter is the last one pushed. Removing it frees its index
          // for the next parameter, which is why an index is never "already
          // removed": tracking removed indexes kept the second of two null
          // tests from dropping its own, now reused, index.
          const i = parseInt(o.right.expression.substring(1), 10);
          if (
            Array.isArray(ctx.preparedParams) &&
            i === ctx.preparedParams.length
          ) {
            ctx.preparedParams.pop();
            if (Array.isArray(ctx.paramOptions)) ctx.paramOptions.splice(i - 1);
          }

          o.right.expression = 'null';
          o.right.isParam = false;
        }
        if (o.operatorType === OperatorType.eq)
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

      if (
        o.left.isParam &&
        o.left.isArray &&
        o.left.value != null &&
        !Array.isArray(o.left.value)
      ) {
        o.left.value = [o.left.value];
      }

      if (
        o.right.isParam &&
        o.right.isArray &&
        o.right.value != null &&
        !Array.isArray(o.right.value)
      ) {
        o.right.value = [o.right.value];
      }

      if (
        o.operatorType === OperatorType.in ||
        o.operatorType === OperatorType.notIn
      ) {
        /* "Not in" holds when the value differs from every element, so it
         * takes ALL: `x != ANY(arr)` is true as soon as one element differs,
         * which is nearly every row. */
        const notIn = o.operatorType === OperatorType.notIn;
        const quantifier = notIn ? 'ALL(' : 'ANY(';
        if (o.left.isArray && !o.right.isArray && o.right.isParam) {
          const left = o.left;
          const right = o.right;
          left.expression = quantifier + left.expression + ')';
          return defFn(ctx, {
            ...o,
            operatorType: OperatorType.eq,
            symbol: notIn ? '!=' : '=',
            left: right,
            right: left,
          });
        }
        if (o.left.isArray && o.right.isArray) {
          if (o.operatorType === OperatorType.notIn)
            o.left.expression = 'not ' + o.left.expression;
          return defFn(ctx, { ...o, symbol: '&&' });
        }
        if (!o.left.isArray && o.right.isArray && o.right.isParam) {
          o.right.expression = quantifier + o.right.expression + ')';
          return defFn(ctx, {
            ...o,
            operatorType: OperatorType.eq,
            symbol: notIn ? '!=' : '=',
          });
        }
      }
      if (o.operatorType === OperatorType.match) {
        if (o.customArgs != null && typeof o.customArgs === 'object')
          throw new TypeError(
            'Match on PostgreSQL takes the text search configuration name ' +
              '(a string) as its third argument, got an object',
          );
        const config = o.customArgs ? String(o.customArgs) : 'simple';
        o.symbol = '@@';
        o.right.expression = `plainto_tsquery('${config.replace(/'/g, '"')}', ${o.right.expression})`;
        return defFn(ctx, o);
      }
    }
    return defFn(ctx, o);
  }

  /**
   * Writes a `Date` as a timestamp literal carrying the process's UTC offset,
   * e.g. `'2026-12-04 14:05:22+03:00'`.
   *
   * The base serializer's wall-time literal has no offset, and PostgreSQL
   * resolves one of those against the **session**'s `TimeZone` - so a
   * `timestamptz` column stored the wrong instant whenever the session's zone
   * was not the process's, which is the usual setup (`TimeZone` left at UTC,
   * the application running somewhere else). The same `Date` bound as a
   * parameter was already stored correctly, because `@sqb/postgres` hands it
   * to the driver untouched and `postgrejs` writes the offset: the two paths
   * disagreed, and this is what makes them agree.
   *
   * Naming the instant does not cost the wall-time rule anything, because
   * PostgreSQL keeps the offset only where the type has one to keep - a
   * `timestamp` takes the clock fields and drops it, a `date` takes the date,
   * a `time` takes the time of day. Measured on PostgreSQL 18.6 with
   * `TimeZone='UTC'` and `'2026-12-04 14:05:22+03:00'`: `timestamptz`
   * `2026-12-04 11:05:22+00`, `timestamp` `2026-12-04 14:05:22`, `date`
   * `2026-12-04`, `time` `14:05:22`.
   *
   * Only a `Date` is rewritten. A Temporal value reaches this serialization
   * type too, and already carries the offset its own type means, so it falls
   * through to the base serializer.
   */
  private _serializeDateValue(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    if (!(o instanceof Date)) return defFn(ctx, o);
    const text = ctx.dateToText(o);
    /* `dateToText` leaves the time of day out at local midnight, and an offset
       can only follow a time. */
    const clock = /^\d{4}-\d{2}-\d{2}$/.test(text) ? text + ' 00:00:00' : text;
    return "'" + clock + utcOffsetText(o) + "'";
  }

  /** Renders a parameter as PostgreSQL's positional `$n` placeholder, `n` being the parameter's 1-based position in `ctx.preparedParams` after `defFn` appends it. */
  private _serializeParameter(
    ctx: SerializeContext,
    o: any,
    defFn: DefaultSerializeFunction,
  ): string {
    ctx.preparedParams = ctx.preparedParams || [];
    defFn(ctx, o);
    return '$' + ctx.preparedParams.length;
  }
}
