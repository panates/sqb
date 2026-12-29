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
  ReturningField,
} from './types.js';

/*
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

/**
 * The state of one `generate()` call, passed to every
 * element while the query is written: the {@link GenerateOptions}, the bind
 * parameters collected so far, and the helpers that write values as SQL.
 *
 * `generate()` creates it. Dialect authors meet it in
 * {@link SerializerExtension.serialize} and {@link SqlElement._serialize};
 * other code does not need it.
 */
export class SerializeContext implements GenerateOptions {
  /**
   * The built-in reserved words. A column name or alias that is one of them
   * is double-quoted; see {@link SerializeContext.isReservedWord}. A dialect
   * adds its own words with {@link SerializerExtension.isReservedWord}.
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
  returningFields?: ReturningField[];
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
   * A comparison sets it while it writes the operand and restores the
   * previous value afterwards, so a nested query inside an operand does not
   * leak the flag.
   */
  inComparisonOperand?: boolean;

  /**
   * Creates the context of one `generate()` call. `generate()` does this; you
   * do not.
   *
   * @param rootQuery - The query being generated. Nested elements can read it.
   * @param opts - The options of the call, copied onto the context.
   */
  constructor(
    /** The query being generated. Nested elements can read it. */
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

  /*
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
  /**
   * Turns a plain value into a generated bind parameter and adds the value to
   * `params`. This is how `strictParams` keeps values out of the SQL text;
   * see `isStrictParamValue()` for the values it applies to.
   *
   * The names are `P_1`, `P_2`, ...; a name that is already in `params` is
   * skipped.
   *
   * @param value - The value to bind.
   * @param opts - The data type of the value, and whether it is an array.
   * @returns The {@link Param} element that takes the place of the value.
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
    /* A plain Uint8Array is not read as binary by every driver: mssql
       rejects it as an invalid string and oracledb binds it as a VECTOR. A
       Buffer over the same memory binds as bytes everywhere. */
    if (value instanceof Uint8Array && !Buffer.isBuffer(value))
      value = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    this.params[name] = value;
    this.orgParams[name] = value;
    return Param({
      name,
      dataType: opts?.dataType,
      isArray: opts?.isArray || Array.isArray(value),
    });
  }

  /**
   * Writes any value as SQL:
   *
   * - `null` and `undefined` as `null`.
   * - An array as a list in parentheses, `(a,b,c)`, through
   *   `SerializationType.ARRAY`.
   * - A {@link SqlElement} as its own SQL, in parentheses when it is a query
   *   or an {@link And}/{@link Or} group.
   * - A `Buffer` or another `Uint8Array` through
   *   `SerializationType.BINARY_VALUE`, as a binary literal; see
   *   {@link SerializeContext.binaryToSQL}.
   * - A `Date` or a Temporal value through `SerializationType.DATE_VALUE`, a
   *   string through `STRING_VALUE`, a boolean through `BOOLEAN_VALUE` and a
   *   number through `NUMBER_VALUE`, so that a dialect can write its own
   *   literal.
   * - Any other object as its JSON text, written as a string literal.
   * - Any other value, such as a bigint, as it is.
   *
   * @param v - The value.
   * @returns The SQL text.
   * @throws TypeError If `v` is a Temporal value that has no SQL date meaning; see {@link SerializeContext.temporalToSQL}.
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
      /* Before the JSON fallback: a Buffer's JSON text is
         `{"type":"Buffer","data":[...]}`, which a binary column takes as
         its bytes without an error. */
      if (v instanceof Uint8Array) {
        return this.serialize(SerializationType.BINARY_VALUE, v, () =>
          this.binaryToSQL(v),
        );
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
   * Writes bytes as the standard SQL binary literal, `X'6162'`, which MySQL,
   * MariaDB and SQLite read. A dialect whose server reads it differently
   * replaces it through `SerializationType.BINARY_VALUE`: PostgreSQL takes
   * `X'..'` as a bit string, SQL Server and Oracle do not read it at all.
   *
   * @param val - The bytes.
   * @returns The literal.
   */
  binaryToSQL(val: Uint8Array): string {
    return "X'" + this.binaryToHex(val) + "'";
  }

  /**
   * Writes bytes as lowercase hexadecimal digits, two per byte, for a
   * dialect that builds its own binary literal.
   *
   * @param val - The bytes.
   * @returns The digits, with no prefix or quotes; empty for no bytes.
   */
  binaryToHex(val: Uint8Array): string {
    return Buffer.from(val.buffer, val.byteOffset, val.byteLength).toString(
      'hex',
    );
  }

  /**
   * Writes a string as a standard SQL literal: in single quotes, with every
   * single quote doubled. A dialect can replace it through
   * `SerializationType.STRING_VALUE`.
   *
   * That is enough on a server that reads a backslash in a literal as an
   * ordinary character: PostgreSQL (with `standard_conforming_strings` on),
   * SQL Server, Oracle and SQLite. The MySQL and MariaDB dialects use
   * `backslashEscapedStringToSQL()` instead.
   *
   * @param val - The string.
   * @returns The quoted literal.
   */
  stringToSQL(val: string): string {
    return "'" + String(val).replace(/'/g, "''") + "'";
  }

  /**
   * Writes a boolean as `true` or `false`. A dialect can replace it through
   * `SerializationType.BOOLEAN_VALUE`, for example with `1` and `0`.
   *
   * @param val - The value; any truthy value gives `true`.
   */
  booleanToSQL(val: any): string {
    return val ? 'true' : 'false';
  }

  /**
   * Writes a number as its string form. A dialect can replace it through
   * `SerializationType.NUMBER_VALUE`.
   *
   * @param val - The number.
   */
  numberToSQL(val: any): string {
    return '' + val;
  }

  /*
   * The fields are read with the local getters, not the UTC ones, because a
   * `Date` is taken to carry a wall time: this method and
   * `new Date('2026-03-11T10:33:45')` are inverses, so a wall time read out
   * of a zone-less column and written back comes out unchanged. Reading with
   * the UTC getters shifted it by the process's offset on every round trip.
   * Every driver this package targets reads such a column the same way -
   * `@sqb/mssql` asks `tedious` for it with `useUTC: false`.
   */
  /**
   * Writes a `Date` as a quoted literal: `'YYYY-MM-DD'` at midnight,
   * otherwise `'YYYY-MM-DD HH:mm:ss'`, plus `.SSS` when it has milliseconds.
   *
   * The date is read in the local time zone of the process, as a wall time,
   * so a value read from a column without a time zone and written back does
   * not change. Most dialects replace this through
   * `SerializationType.DATE_VALUE` with their own literal.
   *
   * @param date - The date.
   * @returns The quoted literal.
   */
  dateToSQL(date: Date): string {
    return "'" + this.dateToText(date) + "'";
  }

  /**
   * The text of {@link SerializeContext.dateToSQL} without the quotes, for a
   * bind value rather than a literal.
   *
   * @param date - The date.
   */
  dateToText(date: Date): string {
    return dateToText(date);
  }

  /**
   * The `Temporal.*` kind of a value, read from its `Symbol.toStringTag`.
   *
   * @param value - Any value.
   * @returns The tag, such as `'Temporal.PlainDate'`, or `undefined` when the value is not a Temporal value.
   */
  temporalTag(value: any): string | undefined {
    const tag = value == null ? undefined : value[Symbol.toStringTag];
    return typeof tag === 'string' && tag.startsWith('Temporal.')
      ? tag
      : undefined;
  }

  /**
   * Writes a Temporal value as a quoted literal. The value is recognised by
   * its `Symbol.toStringTag`, so both the native `Temporal` and a polyfill
   * work.
   *
   * A `PlainDate` is written as a date, a `PlainDateTime` as a wall time
   * (date and time, no offset), and an `Instant` or a `ZonedDateTime` as a
   * moment with its offset (`+00:00` for an `Instant`). The shapes are those
   * of {@link SerializeContext.dateToSQL}, plus the offset.
   *
   * @param value - The Temporal value.
   * @param tag - Its tag, from {@link SerializeContext.temporalTag}.
   * @returns The quoted literal.
   * @throws TypeError For a Temporal type with no SQL date meaning, such as `Temporal.PlainTime` or `Temporal.Duration`, or a value whose text is not ISO-8601.
   */
  temporalToSQL(value: any, tag: string): string {
    return "'" + this.temporalToText(value, tag) + "'";
  }

  /**
   * The text of {@link SerializeContext.temporalToSQL} without the quotes. A
   * parameter that holds a Temporal value is bound as this text, because
   * drivers do not accept Temporal objects.
   *
   * @param value - The Temporal value.
   * @param tag - Its tag, from {@link SerializeContext.temporalTag}.
   * @throws TypeError For a Temporal type with no SQL date meaning, or a value whose text is not ISO-8601.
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
   * Tells whether a word is reserved: in {@link SerializeContext.reservedWords}
   * (not case-sensitive), or for a {@link SerializerExtension} of the
   * current dialect.
   *
   * @param s - The word.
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
   * Double-quotes a name that is a reserved word, such as `order`, so that it
   * can be used as a column name or alias.
   *
   * @param s - The name.
   * @returns The name, quoted when it is reserved; an empty string for an empty name.
   */
  escapeReserved(s: string | undefined | null): string {
    if (!s) return '';
    if (this.isReservedWord(s)) return '"' + s + '"';
    return s;
  }
}

/**
 * Writes a `Date` as text: its wall time in the time zone of the process, to
 * the millisecond, as `YYYY-MM-DD HH:mm:ss.SSS`. Midnight gives only the
 * date, and zero milliseconds are left out.
 *
 * It is the inverse of `parseDateText()` in `@sqb/connect`, so a value
 * written and read back does not change. Adapters use it to bind a `Date` as
 * text.
 *
 * @param date - The date.
 *
 * @internal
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
 * The UTC offset of the process's time zone at the given date, as `±HH:MM`:
 * the form used at the end of a timestamp literal, and the one MySQL's
 * `SET time_zone` accepts. The offset depends on the date, because of
 * daylight saving time.
 *
 * @param date - The date.
 *
 * @internal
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

/*
 * On MySQL and MariaDB, doubling the quote alone is not enough. `''` is a quote either way,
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
/**
 * Writes a string as a literal for a server that reads a backslash in a
 * literal as an escape character: in single quotes, with every backslash and
 * every single quote doubled. The MySQL and MariaDB dialects use it in place
 * of {@link SerializeContext.stringToSQL}.
 *
 * With `NO_BACKSLASH_ESCAPES` in the session's `sql_mode` the server takes a
 * backslash literally, so a doubled backslash arrives as two. Bind values,
 * rather than writing them as literals, when you use that mode.
 *
 * @param val - The string.
 * @returns The quoted literal.
 *
 * @internal
 */
export function backslashEscapedStringToSQL(val: string): string {
  /* Backslash first: doubling the quote afterwards must not have its own
     backslashes doubled again. */
  return "'" + String(val).replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";
}

/*
 * For the dialects whose driver cannot bind an array to one placeholder, and
 * which therefore used to write the list into the SQL text instead. That is
 * what GHSA-3gqm-vr8f-497q was: on MySQL and MariaDB the literal escaper
 * doubles `'` but leaves `\` alone, and both servers read `\` inside a string
 * as an escape unless `NO_BACKSLASH_ESCAPES` is in `sql_mode`, so an element
 * ending in a backslash closed its own literal and the rest of it ran as SQL.
 * A placeholder per element keeps every one of them a bind value.
 */
/**
 * Expands an array parameter into a list of placeholders in parentheses, one
 * for each element, such as `(:names_1,:names_2)`, and records each element
 * in `ctx.preparedParams` and `ctx.paramOptions`. For dialects whose driver
 * cannot bind an array to one placeholder.
 *
 * Only for a dialect that writes named placeholders; `ctx.preparedParams`
 * must be the object form. A name that is already taken, in
 * `preparedParams` or in `ctx.params`, is skipped.
 *
 * @param ctx - The context being serialized into.
 * @param o - The parameter being expanded: its `name` seeds the element names, and its `dataType` is carried onto each element.
 * @param values - The non-empty array to expand.
 * @returns The placeholder list.
 *
 * @internal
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
 * Tells whether a value of an `Insert` or an `Update` is bound as a
 * parameter under `strictParams`: a string, number, boolean or bigint, an
 * array, or bytes (a `Buffer` or another `Uint8Array`). `null`, a
 * {@link SqlElement}, a `Date` and a plain object are written as literals,
 * because a driver cannot be relied on to bind them the way the literal
 * would be written. Bytes are bound because every supported driver binds a
 * `Buffer` as exactly those bytes, and a binary literal is twice their size.
 *
 * @param v - The value.
 *
 * @internal
 */
export function isStrictParamValue(v: any): boolean {
  if (v == null || isSqlElement(v)) return false;
  if (v instanceof Uint8Array) return true;
  return typeof v !== 'object' || Array.isArray(v);
}
