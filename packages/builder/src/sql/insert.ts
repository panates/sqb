import { SerializationType } from '../enums.js';
import { printArray } from '../helpers.js';
import { isStrictParamValue, SerializeContext } from '../serialize-context.js';
import { isRaw, isSelect, isSqlElement } from '../type-guards.js';
import { Raw } from './elements/raw.js';
import { TableName } from './elements/table-name.js';
import { Query } from './query.js';
import { ReturningQuery } from './returning-query.js';
import { Select } from './select.js';

// Implementation class behind the exported `Insert`; the docs are on `export interface Insert`.
class InsertClass extends ReturningQuery {
  /** @internal */
  _table!: TableName | Raw;
  /** @internal */
  _input: any;

  get _type(): SerializationType {
    return SerializationType.INSERT_QUERY;
  }

  /** Writes the `insert into ...` statement. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const o = {
      table: this._table._serialize(ctx),
      columns: this.__serializeColumns(ctx),
      values: this.__serializeValues(ctx),
      returning: this.__serializeReturning(ctx),
    };
    return ctx.serialize(this._type, o, () => this.__defaultSerialize(ctx, o));
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    let out =
      'insert into ' +
      o.table +
      '\n\t(' +
      o.columns +
      ')\n\bvalues\n\t(' +
      o.values +
      ')\b';
    if (o.returning) out += '\n' + o.returning;
    return out;
  }

  /** Serializes the column-name list from the keys of the input. */
  protected __serializeColumns(ctx: SerializeContext): string {
    let arr: string[];
    if (isSelect(this._input)) {
      arr = [];
      const cols = this._input._columns;
      if (cols) {
        for (const col of cols) {
          if ((col as any)._alias) arr.push((col as any)._alias);
          else if ((col as any)._field) arr.push((col as any)._field);
        }
      }
    } else arr = Object.keys(this._input);
    return ctx.serialize(SerializationType.INSERT_QUERY_COLUMNS, arr, () =>
      printArray(arr.map(c => ctx.escapeReserved(c))),
    );
  }

  /**
   * Serializes the `VALUES` list: each input value converted via
   * `ctx.anyToSQL(...)`, or bound as a generated parameter under
   * `strictParams` (see `isStrictParamValue` for which values are).
   */
  protected __serializeValues(ctx: SerializeContext): string {
    if (isSqlElement(this._input)) return this._input._serialize(ctx);

    const arr: string[] = [];
    const allValues = this._input;
    for (const n of Object.keys(allValues)) {
      let v = allValues[n];
      if (ctx.strictParams && isStrictParamValue(v)) v = ctx.toStrictParam(v);
      const s = ctx.anyToSQL(v) || 'null';
      arr.push(s);
    }
    return ctx.serialize(SerializationType.INSERT_QUERY_VALUES, arr, () =>
      printArray(arr),
    );
  }
}

/** Call and construct signatures of {@link Insert}. */
export interface InsertCtor {
  /**
   * Creates an `INSERT` query.
   *
   * @param tableName - The table, as a `[schema.]table` string or a {@link Raw}.
   * @param input - The row to insert: an object of column names and values.
   * @throws TypeError If `tableName` is not a non-empty string or a `Raw`, or `input` is missing, an array, or not an object.
   */
  new (
    tableName: string | Raw,
    input: Record<string, any> | Select | Raw,
  ): Insert;
  /**
   * Creates an `INSERT` query.
   *
   * @param tableName - The table, as a `[schema.]table` string or a {@link Raw}.
   * @param input - The row to insert: an object of column names and values.
   * @throws TypeError If `tableName` is not a non-empty string or a `Raw`, or `input` is missing, an array, or not an object.
   */
  (tableName: string | Raw, input: Record<string, any> | Select | Raw): Insert;
  /** @internal */
  prototype: Insert;
}

/**
 * Creates an `INSERT` query builder. Callable with or without `new`.
 *
 * @see {@link InsertCtor} for the parameters.
 */
export const Insert = function (
  this: Insert,
  tableName: string | Raw,
  input: Record<string, any> | Select | Raw,
) {
  if (!(this instanceof Insert)) return new Insert(tableName, input);
  Query.call(this);
  if (!tableName || !(typeof tableName === 'string' || isRaw(tableName))) {
    throw new TypeError(
      'String or Raw instance required as first argument (tableName) for Insert',
    );
  }
  if (
    !input ||
    !(
      (typeof input === 'object' && !Array.isArray(input)) ||
      isSelect(input) ||
      isRaw(input)
    )
  ) {
    throw new TypeError(
      'Object or Select instance required as second argument (input) for Insert',
    );
  }
  this._table =
    typeof tableName === 'string' ? TableName(tableName) : tableName;
  this._input = input;
} as InsertCtor;

Insert.prototype = InsertClass.prototype;
Insert.prototype.constructor = Insert;

/**
 * An `INSERT` query builder, written as
 * `insert into <table> (<columns>) values (<values>) [returning ...]`. It inserts
 * one row from an object of column names and values.
 *
 * Values are written as literals, or as {@link Param} placeholders. With
 * `generate({ strictParams: true })` strings, numbers, booleans, bigints and
 * arrays become generated bind parameters instead. Add a `RETURNING` clause with
 * {@link ReturningQuery.returning | returning()}.
 *
 * Create one with {@link Insert}, with or without `new`.
 *
 * @example
 * ```ts
 * Insert('customers', { given_name: 'John', family_name: 'Doe' }).generate().sql;
 * // insert into customers (given_name, family_name) values ('John', 'Doe')
 *
 * Insert('customers', { id: Param('id'), name: Param('name') })
 *   .returning('id')
 *   .generate({ params: { id: 1, name: 'Abc' } }).sql;
 * // insert into customers (id, name) values (:id, :name) returning id
 * ```
 */
export interface Insert extends InsertClass {}

/**
 * Tells whether a value is an {@link Insert} query. The same as {@link isInsert}.
 *
 * @param value - The value to test.
 */
export function isInsertQuery(value: any): value is Insert {
  return isSqlElement(value, SerializationType.INSERT_QUERY);
}
