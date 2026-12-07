import { type DataType, SerializationType } from './enums.js';
import { SerializerRegistry } from './extensions.js';
import { protectLiteral } from './literal-guard.js';
import { Param } from './sql/elements/param.js';
import { Query } from './sql/index.js';
import { isLogicalOperator, isQuery, isSqlElement } from './type-guards.js';
import type {
  DefaultSerializeFunction,
  GenerateOptions,
  ParamOptions,
} from './types.js';

/**
 * Carries all per-`generate()`-call state through the serialization of a
 * query tree: the effective {@link GenerateOptions}, the accumulating bind
 * parameters/metadata, and the low-level value-to-SQL conversion helpers
 * every {@link SqlElement} calls into via `ctx.anyToSQL(...)` /
 * `ctx.serialize(...)`. One instance is created per `Query.generate()` call
 * and threaded through the whole `_serialize()` call tree.
 */
/**
 * Rewrites an ISO-8601 date-time into the literal shape {@link
 * SerializeContext.dateToSQL} produces: a space in place of the `T`, and
 * milliseconds padded to three digits, left out when they are zero. With
 * `keepOffset` the trailing offset is kept and `Z` is written as `+00:00`, so
 * the literal states the moment itself instead of leaving it to the database
 * session's zone.
 */
function normalizeIsoLiteral(iso: string, keepOffset?: boolean): string {
  const m = iso.match(
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})?$/,
  );
  if (!m) throw new TypeError(`"${iso}" is not an ISO-8601 date-time`);
  const [, date, time, frac, zone] = m;
  let out = date + ' ' + time;
  const ms = frac ? (frac + '000').substring(0, 3) : '000';
  if (ms !== '000') out += '.' + ms;
  if (keepOffset) {
    const z = !zone || zone === 'Z' ? '+00:00' : zone;
    out += z.length === 5 ? z.substring(0, 3) + ':' + z.substring(3) : z;
  }
  return out;
}

export class SerializeContext implements GenerateOptions {
  /**
   * Built-in ANSI-ish reserved words that get double-quoted when they appear
   * as a bare identifier (column/table/alias name) - see
   * {@link SerializeContext.isReservedWord}. A dialect extension can extend
   * this set further via `SerializerExtension.isReservedWord`.
   */
  readonly reservedWords = new Set([
    'schema',
    'table',
    'field',
    'index',
    'foreign',
    'key',
    'select',
    'insert',
    'update',
    'delete',
    'with',
    'merge',
    'join',
    'inner',
    'outer',
    'left',
    'right',
    'full',
    'from',
    'where',
    'order',
    'by',
    'group',
    'having',
    'acs',
    'ascending',
    'dsc',
    'descending',
    'distinct',
    'and',
    'or',
    'not',
    'between',
    'null',
    'like',
    'ilike',
    'count',
    'sum',
    'average',
    'avg',
    'cascade',
    'authorization',
    'create',
    'add',
    'drop',
    'alter',
    'index',
    'private',
    'sequence',
    'default',
    'constraint',
    'references',
    'primary',
    'foreign',
    'user',
    'password',
    'all',
    'as',
    'asc',
    'case',
    'cast',
    'check',
    'column',
    'desc',
    'else',
    'end',
    'for',
    'in',
    'into',
    'is',
    'on',
    'then',
    'to',
    'union',
    'unique',
    'when',
  ]);

  dialect?: string;
  prettyPrint?: boolean;
  params?: Record<string, any>;
  /** Snapshot of `params` as they were before serialization started, before any implicit params (e.g. from `strictParams`) were added. */
  orgParams?: Record<string, any>;
  dialectVersion?: string;
  strictParams?: boolean;
  /** Listeners registered on the root query's `'serialize'` event, tried before any registered {@link SerializerExtension}. */
  serializeHooks?: Function[];
  /** Accumulated per-parameter type/array metadata, built up as {@link Param} elements serialize. */
  paramOptions?: Record<string, ParamOptions> | ParamOptions[];
  /** Accumulated bind parameter values, built up as {@link Param} elements serialize - this becomes `GenerateResult.params`. */
  preparedParams?: Record<string, any> | any[];
  /** Accumulated `RETURNING`/`OUTPUT` column info, built up as {@link ReturningColumn} elements serialize - this becomes `GenerateResult.returningFields`. */
  returningFields?: { field: string; alias?: string }[];
  /** Counter used to generate unique names (`P_1`, `P_2`, ...) for parameters synthesized under `strictParams`. */
  strictParamGenId?: number;
  /**
   * True while the right-hand operand of a comparison is being serialized.
   *
   * A dialect hook on `EXTERNAL_PARAMETER` sees every parameter and cannot
   * otherwise tell one that is being *compared against* from one that is a
   * *value* - `Insert('t', { a: [1, 2] })` for an array or JSON column. The
   * difference matters for an array: comparing against it means `IN (...)`,
   * one placeholder per element, while a value has to stay bound whole.
   *
   * {@link CompOperator.__serializeItem} sets this around the operand it
   * serializes and restores the previous value afterwards, so a nested query
   * inside an operand does not leak the flag.
   */
  inComparisonOperand?: boolean;

  /**
   * @param rootQuery - The query being serialized; retained so nested elements can refer back to it if needed.
   * @param opts - Initial {@link GenerateOptions}, shallow-copied onto this context.
   */
  constructor(
    readonly rootQuery: Query,
    opts?: GenerateOptions,
  ) {
    if (opts) Object.assign(this, opts);
  }

  /**
   * Serializes one SQL fragment, giving customization a chance to intercept
   * it before falling back to the built-in behavior. Every `_serialize()`
   * implementation in this package funnels its fragment output through this
   * method rather than returning built SQL directly, which is what makes
   * per-query `serialize` event hooks and dialect extensions able to
   * override any individual piece of a query.
   *
   * Resolution order: (1) this context's `serializeHooks` (the root query's
   * `'serialize'` event listeners), in registration order; (2) every
   * registered {@link SerializerExtension} matching `this.dialect`, in
   * registration order; (3) `fallback`. The first of these to return a
   * non-`null`/`undefined` string wins.
   *
   * @param type - The {@link SerializationType} (or extension-defined string) of the fragment.
   * @param o - The fragment-specific data passed to hooks/extensions/fallback.
   * @param fallback - The built-in serializer to use if nothing intercepts this fragment.
   * @returns The resulting SQL text for this fragment.
   */
  serialize(type: string, o: any, fallback: DefaultSerializeFunction): string {
    if (this.serializeHooks) {
      for (const hook of this.serializeHooks) {
        const s = hook(this, type, o, fallback);
        if (s != null) return s;
      }
    }
    for (const ext of SerializerRegistry.items()) {
      if (ext.dialect === this.dialect && ext.serialize) {
        const s = ext.serialize(this, type, o, fallback);
        if (s != null) return s;
      }
    }
    return fallback(this, o);
  }

  /**
   * Turns a plain value into a generated bind parameter (`P_1`, `P_2`, ...),
   * registering the value in `params`/`orgParams`. This is how
   * `strictParams` keeps literal values out of the SQL text - see
   * {@link isStrictParamValue} for which values qualify in a value
   * position, and `CompOperator` for comparison operands.
   *
   * The name holds nothing but letters, digits and `_`, because that is all a
   * driver's own named-placeholder support can be relied on to read. It used
   * to be `P$_1`, and the `$` made every query carrying a plain value fail to
   * execute on `@sqb/mysql` and `@sqb/mariadb`: both hand `:name` references
   * to the driver, and both drivers end a name at the first character outside
   * that set, so `:P$_1` was read as a parameter called `P` with no value.
   *
   * The `$` was there to keep a generated name clear of one a caller chose, so
   * the counter now skips a name that is already taken instead - which also
   * covers a caller whose own `Param` happens to be called `P_1`.
   */
  toStrictParam(
    value: any,
    opts?: { dataType?: DataType; isArray?: boolean },
  ): Param {
    this.strictParamGenId = this.strictParamGenId || 0;
    this.params = this.params || {};
    this.orgParams = this.orgParams || {};
    let name: string;
    do {
      name = 'P_' + ++this.strictParamGenId;
    } while (name in this.params);
    this.params[name] = value;
    this.orgParams[name] = value;
    return Param({
      name,
      dataType: opts?.dataType,
      isArray: opts?.isArray || Array.isArray(value),
    });
  }

  /**
   * Converts an arbitrary JS value into its SQL literal/expression form:
   * `null` becomes `null`; an array becomes a parenthesized, comma-joined
   * list of the converted elements (going through
   * `SerializationType.ARRAY`, so a dialect can override array literal
   * syntax); a {@link SqlElement} becomes its own `_serialize()` result
   * (parenthesized when it's a sub-query or logical operator, so operator
   * precedence is preserved); a `Date`, string, boolean, or number becomes
   * the corresponding `*ToSQL()` conversion below, each routed through
   * `serialize()` so a dialect can override the literal format (e.g. a
   * different date literal syntax). Anything else is JSON-stringified and
   * quoted as a string literal.
   */
  anyToSQL(v): string {
    if (v == null) return 'null';
    if (Array.isArray(v)) {
      const vv = v.map(x => this.anyToSQL(x));
      return (
        this.serialize(SerializationType.ARRAY, vv, () => '(' + vv.join(',')) +
        ')'
      );
    }
    if (typeof v === 'object') {
      if (isSqlElement(v)) {
        const s = v._serialize(this);
        return s
          ? isQuery(v) || isLogicalOperator(v)
            ? '(' + s + ')'
            : s
          : /* istanbul ignore next */ '';
      }
      if (v instanceof Date) {
        return this.serialize(SerializationType.DATE_VALUE, v, () =>
          this.dateToSQL(v),
        );
      }
      const tag = this.temporalTag(v);
      if (tag) {
        return this.serialize(SerializationType.DATE_VALUE, v, () =>
          this.temporalToSQL(v, tag),
        );
      }
      /* The JSON text is a string literal like any other, so it goes through
         the same `STRING_VALUE` hook. Calling `stringToSQL` directly here
         would bypass a dialect's own escaper - which on MySQL and MariaDB is
         the one that handles the backslash, and `JSON.stringify` emits
         backslashes (`\"`, `\\`, `\uXXXX`) by design. That cannot be broken
         out of, because JSON always leaves a backslash run even and so never
         puts a lone one against the closing quote, but it does arrive
         corrupted: `{ k: '\\' }` reached the server a backslash short. */
      const json = JSON.stringify(v);
      return protectLiteral(
        this.serialize(SerializationType.STRING_VALUE, json, () =>
          this.stringToSQL(json),
        ),
      );
    }
    if (typeof v === 'string') {
      return protectLiteral(
        this.serialize(SerializationType.STRING_VALUE, v, () =>
          this.stringToSQL(v),
        ),
      );
    }
    if (typeof v === 'boolean') {
      return this.serialize(SerializationType.BOOLEAN_VALUE, v, () =>
        this.booleanToSQL(v),
      );
    }
    if (typeof v === 'number') {
      return this.serialize(SerializationType.NUMBER_VALUE, v, () =>
        this.numberToSQL(v),
      );
    }
    if (isSqlElement(v)) return v._serialize(this);
    return v;
  }

  /**
   * Default string-literal serializer: wraps `val` in single quotes,
   * doubling any embedded single quote to escape it (standard SQL string
   * literal escaping). Overridable per dialect via
   * `SerializationType.STRING_VALUE`.
   *
   * Doubling the quote is the whole job only on a server that reads a
   * backslash inside a string literal as an ordinary character - which is
   * standard SQL, and true of PostgreSQL (with
   * `standard_conforming_strings` on), SQL Server, Oracle and SQLite. MySQL
   * and MariaDB do not: see {@link backslashEscapedStringToSQL}, which their
   * dialects use instead.
   */
  stringToSQL(val: string): string {
    return "'" + String(val).replace(/'/g, "''") + "'";
  }

  /**
   * Default boolean-literal serializer: emits the bare SQL keywords `true`/
   * `false`. Overridable per dialect via `SerializationType.BOOLEAN_VALUE`
   * (e.g. a dialect without a native boolean type might emit `1`/`0`).
   */
  booleanToSQL(val: any): string {
    return val ? 'true' : 'false';
  }

  /**
   * Default number-literal serializer: emits the value via string
   * coercion. Overridable per dialect via `SerializationType.NUMBER_VALUE`.
   */
  numberToSQL(val: any): string {
    return '' + val;
  }

  /**
   * Default date-literal serializer: formats `date` as a quoted
   * `'YYYY-MM-DD'` literal, extended to `'YYYY-MM-DD HH:mm:ss'`, plus
   * `.SSS` when it carries milliseconds, once it has a time of day.
   *
   * The fields are read with the local getters, not the UTC ones, because a
   * `Date` is taken to carry a wall time: this method and
   * `new Date('2026-03-11T10:33:45')` are inverses, so a wall time read out
   * of a zone-less column and written back comes out unchanged. Reading with
   * the UTC getters shifted it by the process's offset on every round trip.
   * Every driver this package targets reads such a column the same way -
   * `@sqb/mssql` asks `tedious` for it with `useUTC: false`.
   *
   * Overridable per dialect via `SerializationType.DATE_VALUE` (most
   * dialects need a dialect-specific date/timestamp literal syntax).
   */
  dateToSQL(date: Date): string {
    return "'" + this.dateToText(date) + "'";
  }

  /** {@link dateToSQL} without the quotes, for a bind value rather than a literal. */
  dateToText(date: Date): string {
    return dateToText(date);
  }

  /**
   * The `Temporal.*` kind of `value`, read from its `Symbol.toStringTag`, or
   * `undefined` when it is not a Temporal value.
   */
  temporalTag(value: any): string | undefined {
    const tag = value == null ? undefined : value[Symbol.toStringTag];
    return typeof tag === 'string' && tag.startsWith('Temporal.')
      ? tag
      : undefined;
  }

  /**
   * Date-literal serializer for a Temporal value, recognised by its
   * `Symbol.toStringTag` rather than by `instanceof`, so it works with the
   * native `Temporal` and with a polyfill, and this package needs no
   * dependency on either.
   *
   * Each kind renders the literal its own type means, which is the point of
   * accepting them: a `PlainDateTime` is a wall time and is written field for
   * field, with no zone to guess and nothing for a DST change to shift; a
   * `PlainDate` is a bare date; an `Instant` and a `ZonedDateTime` are moments
   * and keep an explicit offset, the `Instant`'s being `+00:00`. The shapes are
   * the same ones {@link dateToSQL} produces, plus the offset, so a dialect
   * that already overrides `SerializationType.DATE_VALUE` keeps working.
   *
   * @throws {@link TypeError} For a Temporal type with no SQL date meaning, such as `Temporal.PlainTime` or `Temporal.Duration`.
   */
  temporalToSQL(value: any, tag: string): string {
    return "'" + this.temporalToText(value, tag) + "'";
  }

  /**
   * {@link temporalToSQL} without the quotes. A bind value needs the same text,
   * because a Temporal object means nothing to a driver - `oracledb` rejects
   * one with NJS-044 - so a parameter carrying one is bound as this string and
   * the dialect wraps the placeholder in the matching constructor.
   */
  temporalToText(value: any, tag: string): string {
    if (tag === 'Temporal.PlainDate') {
      const d = value.toString();
      /* The tag is all that identifies the value, and any object can carry it,
         so the text is checked before it reaches the literal. */
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d))
        throw new TypeError(`"${d}" is not an ISO-8601 date`);
      return d;
    }
    if (tag === 'Temporal.PlainDateTime')
      return normalizeIsoLiteral(value.toString());
    if (tag === 'Temporal.Instant' || tag === 'Temporal.ZonedDateTime')
      /* `[` is excluded from the class as well as `]`, so the bracket part can
         be matched only one way. With `[^\]]*` alone it could also match a `[`,
         which let the engine retry from every `[` in the string - a polynomial
         ReDoS on a value whose `toString()` an attacker influences, which a
         duck-typed Temporal value is. */
      return normalizeIsoLiteral(
        value.toString().replace(/\[[^[\]]*]$/, ''),
        true,
      );
    throw new TypeError(
      tag + ' has no SQL date or timestamp meaning, so it cannot be serialized',
    );
  }

  /**
   * Checks whether `s` is a reserved word - either in the built-in
   * {@link SerializeContext.reservedWords} set, or according to any
   * registered {@link SerializerExtension} for the current dialect.
   */
  isReservedWord(s: string | undefined | null): boolean {
    if (!s) return false;
    if (this.reservedWords.has(s.toLowerCase())) return true;
    for (const ext of SerializerRegistry.items()) {
      if (ext.dialect === this.dialect && ext.isReservedWord) {
        if (ext.isReservedWord(this, s)) return true;
      }
    }
    return false;
  }

  /**
   * Returns `s` double-quoted if it {@link isReservedWord}, or unchanged
   * otherwise. Used whenever a bare identifier (column, alias, table name)
   * is emitted, so a reserved word like `"order"` doesn't break the
   * generated SQL.
   */
  escapeReserved(s: string | undefined | null): string {
    if (!s) return '';
    if (this.isReservedWord(s)) return '"' + s + '"';
    return s;
  }
}

/**
 * The one rule for writing a `Date` as text: its wall time in the process's
 * zone, to the millisecond, with the time left off when it is midnight.
 *
 * Read with the local getters, never the UTC ones, because a `Date` in SQB is
 * a wall time; see {@link SerializeContext.dateToSQL} for why. This is the
 * inverse of `parseDateText()` in `@sqb/connect`, so a value written and read
 * back is unchanged in any zone. Exported so a driver that has to hand the
 * text to its own bind layer writes it the same way the literal would have
 * been written.
 */
export function dateToText(date: Date): string {
  const pad2 = (v: number) => (v <= 9 ? '0' + v : '' + v);
  const d = date.getDate();
  const m = date.getMonth() + 1;
  const y = date.getFullYear();
  const h = date.getHours();
  const n = date.getMinutes();
  const s = date.getSeconds();
  const ms = date.getMilliseconds();
  let str: string = y + '-' + pad2(m) + '-' + pad2(d);
  /* istanbul ignore else */
  if (h + n + s + ms) {
    str += ' ' + pad2(h) + ':' + pad2(n) + ':' + pad2(s);
    if (ms) str += '.' + (ms <= 9 ? '00' + ms : ms <= 99 ? '0' + ms : ms);
  }
  return str;
}

/**
 * `date`'s UTC offset written as `±HH:MM` - the shape SQL uses at the end of a
 * timestamp literal, and the one MySQL's `SET time_zone` accepts.
 *
 * Read from the `Date` rather than from the zone's name, because the offset of
 * a zone depends on the date: half the year Europe/Berlin is `+01:00` and half
 * `+02:00`.
 */
export function utcOffsetText(date: Date): string {
  const pad2 = (v: number) => (v <= 9 ? '0' + v : '' + v);
  /* `getTimezoneOffset()` counts minutes *west* of UTC, the opposite way round
     from how an offset is written. */
  const total = -date.getTimezoneOffset();
  const abs = Math.abs(total);
  return (
    (total < 0 ? '-' : '+') + pad2(Math.floor(abs / 60)) + ':' + pad2(abs % 60)
  );
}

/**
 * String-literal serializer for a server that reads a backslash inside a
 * string literal as an escape character: it doubles the backslash as well as
 * the single quote. MySQL and MariaDB are those servers, and their dialects
 * install this in place of {@link SerializeContext.stringToSQL}.
 *
 * Doubling the quote alone is not enough there. `''` is a quote either way,
 * but a value *ending* in a backslash turns the first quote of that pair into
 * an escaped quote - `\''` reads as `\'` then `'` - so the literal closes one
 * character early and whatever follows in the value is parsed as SQL. That is
 * GHSA-3gqm-vr8f-497q, which the `IN (...)` list made reachable through
 * `@sqb/connect`; the same escaper is reached by any literal a caller
 * serializes with `strictParams` off, so it is fixed here too.
 *
 * Only the backslash and the quote are doubled. The other characters a driver
 * usually escapes - NUL, newline, carriage return, Ctrl-Z - cannot end a
 * string literal, so they are left as they are rather than widened into a
 * second behaviour change.
 *
 * **The one caveat.** The doubled backslash is exact while
 * `NO_BACKSLASH_ESCAPES` is out of the session's `sql_mode`, which is the
 * default on both servers and the mode the serializer cannot see from here.
 * With that mode *set*, the server takes a backslash literally, so a doubled
 * one arrives as two: the value is altered. The literal still closes where it
 * should - the quote is doubled either way - so this trades an injection for
 * a visible, mode-dependent data change, deliberately. A caller running with
 * `NO_BACKSLASH_ESCAPES` should bind values rather than inline them, which is
 * what `@sqb/connect` already does for a comparison value.
 */
export function backslashEscapedStringToSQL(val: string): string {
  /* Backslash first: doubling the quote afterwards must not have its own
     backslashes doubled again. */
  return "'" + String(val).replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";
}

/**
 * Expands one array-valued parameter into a parenthesised list of
 * placeholders, one per element - `(:names_1, :names_2)` - registering each
 * element in `ctx.preparedParams`/`ctx.paramOptions` the way
 * {@link Param}'s own serializer registers a single value.
 *
 * For the dialects whose driver cannot bind an array to one placeholder, and
 * which therefore used to write the list into the SQL text instead. That is
 * what GHSA-3gqm-vr8f-497q was: on MySQL and MariaDB the literal escaper
 * doubles `'` but leaves `\` alone, and both servers read `\` inside a string
 * as an escape unless `NO_BACKSLASH_ESCAPES` is in `sql_mode`, so an element
 * ending in a backslash closed its own literal and the rest of it ran as SQL.
 * A placeholder per element keeps every one of them a bind value.
 *
 * Only for a dialect that emits named placeholders, since that is what it
 * returns; `ctx.preparedParams` is expected to be the object form.
 *
 * A name is skipped when it is already taken, in `preparedParams` or in the
 * caller's own `params` - the collision rule {@link
 * SerializeContext.toStrictParam} follows, for a caller who happens to own
 * `names_1` themselves.
 *
 * @param ctx - The context being serialized into.
 * @param o - The parameter being expanded: its `name` seeds the element names, and its `dataType` is carried onto each element.
 * @param values - The non-empty array to expand.
 */
export function expandArrayParam(
  ctx: SerializeContext,
  o: { name: string; dataType?: DataType; isArray?: boolean },
  values: any[],
): string {
  const prepared = (ctx.preparedParams = (ctx.preparedParams || {}) as Record<
    string,
    any
  >);
  const options = (ctx.paramOptions = (ctx.paramOptions || {}) as Record<
    string,
    ParamOptions
  >);
  const placeholders: string[] = [];
  let i = 0;
  for (const element of values) {
    /* `?? null` like a single parameter: a driver rejects `undefined`, and an
       element that was `undefined` used to be written as the literal `null`. */
    let value = element ?? null;
    /* Same as a single parameter: a Temporal object means nothing to a
       driver, so it is bound as the text its type stands for. */
    const temporalTag = ctx.temporalTag(value);
    if (temporalTag) value = ctx.temporalToText(value, temporalTag);
    let name: string;
    do {
      name = o.name + '_' + ++i;
    } while (name in prepared || (ctx.params && name in ctx.params));
    prepared[name] = value;
    /* An element is a single value, whatever the operand was. */
    options[name] = { dataType: o.dataType, isArray: false };
    placeholders.push(':' + name);
  }
  return '(' + placeholders.join(',') + ')';
}

/**
 * Whether a value in a value position (an `Insert`'s `VALUES`, an
 * `Update`'s `SET`) is bound as a parameter under `strictParams`: a
 * string, number, boolean or bigint, or an array of values. `null`, a
 * `SqlElement` (`Param`, `Raw`, a sub-query, ...), a `Date`, a `Buffer` and
 * a plain object (serialized as a JSON string literal) keep their literal
 * serialization - a driver cannot be relied on to bind those as the
 * literal would have been written.
 */
export function isStrictParamValue(v: any): boolean {
  if (v == null || isSqlElement(v)) return false;
  return typeof v !== 'object' || Array.isArray(v);
}
