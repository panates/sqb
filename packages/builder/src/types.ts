import { DataType, SerializationType } from './enums.js';
import type { SerializeContext } from './serialize-context.js';

/**
 * A function that can replace how one part of a query is written. Used as
 * {@link SerializerExtension.serialize} by dialects, and as a listener of a
 * query's `'serialize'` event.
 *
 * @param ctx - The active serialization context for the current `generate()` call.
 * @param type - The {@link SerializationType} (or extension-defined string) of the fragment being serialized.
 * @param obj - The fragment-specific data being serialized (shape depends on `type`).
 * @param defFn - The library's default serializer for this fragment; call it to fall back to standard SQL.
 * @returns The SQL text for this fragment, or `undefined`/`null` to defer to the next hook, extension, or the default serializer.
 */
export type SerializeFunction = (
  ctx: SerializeContext,
  type: SerializationType | string,
  obj: any,
  defFn: DefaultSerializeFunction,
) => string | undefined;

/**
 * Signature of the library's built-in fallback serializer for a given
 * fragment, passed to a {@link SerializeFunction} so it can defer to the
 * default behavior after inspecting or short-circuiting on the fragment.
 */
export type DefaultSerializeFunction = (
  ctx: SerializeContext,
  o: any,
) => string;

/**
 * Signature of a dialect extension's reserved-word check, used by
 * {@link SerializeContext.isReservedWord} to add dialect-specific keywords
 * (beyond the built-in ANSI reserved word set) that must be quoted when they
 * appear as an identifier.
 */
export type IsReservedWordFunction = (
  ctx: SerializeContext,
  s: string,
) => boolean;

/**
 * A dialect plugin registered via {@link SerializerRegistry.register}. Lets a
 * `@sqb/*-dialect` package override how specific SQL fragments serialize for
 * one `dialect` name (e.g. `'postgres'`, `'oracle'`), and/or extend the set
 * of identifiers that must be quoted because they're reserved words in that
 * dialect.
 */
export interface SerializerExtension {
  /** The dialect name this extension applies to (matched against `GenerateOptions.dialect`). */
  dialect: string;
  /** Optional per-fragment serialization override for this dialect. */
  serialize?: SerializeFunction;
  /** Optional dialect-specific reserved-word check, in addition to the built-in ANSI set. */
  isReservedWord?: IsReservedWordFunction;
}

/**
 * Options accepted by a query's `generate()` method, controlling which
 * dialect the SQL is produced for and how parameters/formatting are handled.
 */
export interface GenerateOptions {
  /**
   * The dialect to write the SQL for, such as `postgres`, `oracle` or
   * `sqlite`. It takes effect only when the dialect package, such as
   * `@sqb/postgres-dialect`, has been imported. Without it the generic SQL
   * is written.
   */
  dialect?: string;
  /** When true, formats the generated SQL across multiple indented lines instead of a single compact line. */
  prettyPrint?: boolean;
  /** Values of the {@link Param} placeholders of the query, keyed by name. Values set with `Query.values()` win over these. */
  params?: Record<string, any>;
  /** Optional dialect version string, forwarded to dialect extensions that need to branch on it (e.g. syntax available only from a certain version). */
  dialectVersion?: string;
  /**
   * When true, plain values are rewritten into generated bind parameters
   * (`P_1`, `P_2`, ...) instead of being inlined as SQL literals: every
   * value on the right-hand side of a comparison operator (see
   * `CompOperator`), and the string, number, boolean, bigint and array
   * values of an `Insert`'s `VALUES` and an `Update`'s `SET` (see
   * `isStrictParamValue`). Useful for producing parameterized SQL for
   * prepared-statement execution; `@sqb/connect` always generates with it.
   */
  strictParams?: boolean;
}

/**
 * Per-parameter metadata attached to a bind parameter during serialization,
 * so a database driver can bind the value with the right type/array-ness
 * instead of relying on inference.
 */
export interface ParamOptions {
  /** The parameter's portable data type, if known. */
  dataType?: DataType;
  /** Whether the bound value is (or should be treated as) an array. */
  isArray?: boolean;
}

/**
 * A column requested with `returning()`, as listed in
 * `GenerateResult.returningFields`.
 */
export interface ReturningField {
  /** The column name. */
  field: string;
  /** The alias the column is returned under, if one was given. */
  alias?: string;
}

/**
 * The result of calling `generate()` on a query: the SQL text plus enough
 * metadata to execute it against a real database driver.
 */
export interface GenerateResult {
  /** The generated SQL text. */
  sql: string;
  /** Bind parameter values, keyed by name (or as a positional array, depending on dialect). */
  params?: any;
  /** Per-parameter type/array metadata, in the same shape (object or array) as `params`. */
  paramOptions?: Record<string, ParamOptions> | ParamOptions[];
  /**
   * The columns requested with `returning()`, if any. Each entry has the
   * column name in `field` and its alias, if one was given, in `alias`.
   */
  returningFields?: ReturningField[];
}
