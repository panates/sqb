import { SerializationType } from '../enums.js';
import { printArray } from '../helpers.js';
import { isStrictParamValue, SerializeContext } from '../serialize-context.js';
import { isRaw, isSelect, isTableName } from '../type-guards.js';
import { Raw } from './elements/raw.js';
import { TableName } from './elements/table-name.js';
import { And } from './operators/and.js';
import { LogicalOperator } from './operators/logical-operator.js';
import { Query } from './query.js';
import { ReturningQuery } from './returning-query.js';
import type { Select } from './select.js';

// Implementation class behind the exported `Update`; the docs are on `export interface Update`.
class UpdateClass extends ReturningQuery {
  /** @internal */
  _table!: TableName | Raw;
  /** @internal */
  _input: any;
  /** @internal */
  _where?: LogicalOperator;

  get _type(): SerializationType {
    return SerializationType.UPDATE_QUERY;
  }

  /**
   * Adds conditions to the `WHERE` clause. All conditions, from every call,
   * are joined with `AND`.
   *
   * @param operator - Operator elements, {@link Raw} elements, or
   * plain-object conditions such as `{ 'id >': 5 }`. See
   * {@link LogicalOperator} for the object form.
   * @returns This query, for chaining.
   * @throws TypeError If a condition is not valid; see {@link LogicalOperator.add}.
   * @throws Error If an object key names an unknown operator.
   */
  where(...operator: any[]): this {
    this._where = this._where || new And();
    this._where.add(...operator);
    return this;
  }

  /** Writes the `update ... set ...` statement. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const o = {
      table: this._table._serialize(ctx),
      values: this.__serializeValues(ctx),
      where: this.__serializeWhere(ctx),
      returning: this.__serializeReturning(ctx),
    };
    return ctx.serialize(this._type, o, () => this.__defaultSerialize(ctx, o));
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    let out = 'update ' + o.table + ' set \n\t' + o.values + '\b';
    if (o.where) out += '\n' + o.where;
    if (o.returning) out += '\n' + o.returning;
    return out;
  }

  /**
   * Serializes the `SET` clause: each input key/value pair as
   * `field = value`, with reserved-word field names escaped. Under
   * `strictParams` a value is bound as a generated parameter instead of
   * being written as a literal (see `isStrictParamValue` for which are).
   */
  protected __serializeValues(ctx: SerializeContext): string {
    const arr: { field: string; value: any }[] = [];
    const allValues = this._input;
    for (const n of Object.getOwnPropertyNames(allValues)) {
      let v = allValues[n];
      if (ctx.strictParams && isStrictParamValue(v)) v = ctx.toStrictParam(v);
      const value = ctx.anyToSQL(v);
      arr.push({
        field: n,
        value,
      });
    }
    return ctx.serialize(SerializationType.UPDATE_QUERY_VALUES, arr, () => {
      const a = arr.map(o => ctx.escapeReserved(o.field) + ' = ' + o.value);
      return printArray(a, ',');
    });
  }

  /** Serializes the `WHERE` clause, or an empty string if none was set. */
  protected __serializeWhere(ctx: SerializeContext): string {
    if (!this._where) return '';
    const s = this._where._serialize(ctx);
    return ctx.serialize(SerializationType.CONDITIONS_BLOCK, s, () =>
      /* istanbul ignore next */
      s ? 'where ' + s : '',
    );
  }
}

/** Call and construct signatures of {@link Update}. */
export interface UpdateCtor {
  /**
   * Creates an `UPDATE` query.
   *
   * @param tableName - The table, as a `[schema.]table [alias]` string, a {@link TableName} or a {@link Raw}.
   * @param input - The new values: an object of column names and values.
   * @throws TypeError If `tableName` is not a non-empty string, a `TableName` or a `Raw`, or `input` is missing, an array, or not an object.
   */
  new (
    tableName: string | TableName | Raw,
    input: Record<string, any> | Select | Raw,
  ): Update;
  /**
   * Creates an `UPDATE` query.
   *
   * @param tableName - The table, as a `[schema.]table [alias]` string, a {@link TableName} or a {@link Raw}.
   * @param input - The new values: an object of column names and values.
   * @throws TypeError If `tableName` is not a non-empty string, a `TableName` or a `Raw`, or `input` is missing, an array, or not an object.
   */
  (
    tableName: string | TableName | Raw,
    input: Record<string, any> | Select | Raw,
  ): Update;
  /** @internal */
  prototype: Update;
}

/**
 * Creates an `UPDATE` query builder. Callable with or without `new`.
 *
 * @see {@link UpdateCtor} for the parameters.
 */
export const Update = function (
  this: Update,
  tableName: string | TableName | Raw,
  input: Record<string, any> | Select | Raw,
) {
  if (!(this instanceof Update)) return new Update(tableName, input);
  Query.call(this);
  if (!(
    tableName &&
    (isTableName(tableName) ||
      typeof tableName === 'string' ||
      isRaw(tableName))
  )) {
    throw new TypeError(
      'String or Raw instance required as first argument (tableName) for Update',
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
      'Object or Raw instance required as second argument (input) for Update',
    );
  }
  this._table = isTableName(tableName)
    ? tableName
    : typeof tableName === 'string'
      ? new TableName(tableName)
      : tableName;
  this._input = input;
} as UpdateCtor;

Update.prototype = UpdateClass.prototype;
Update.prototype.constructor = Update;

/**
 * An `UPDATE` query builder, written as
 * `update <table> set <column> = <value>, ... [where ...] [returning ...]`. The
 * new values come from an object of column names and values.
 *
 * Values are written as literals, or as {@link Param} placeholders. With
 * `generate({ strictParams: true })` strings, numbers, booleans, bigints and
 * arrays become generated bind parameters instead. Add a `RETURNING` clause with
 * {@link ReturningQuery.returning | returning()}.
 *
 * Create one with {@link Update}, with or without `new`.
 *
 * @example
 * ```ts
 * Update('customers', { id: 2, name: 'aaa' }).where(Eq('id', 1)).generate().sql;
 * // update customers set id = 2, name = 'aaa' where id = 1
 * ```
 */
export interface Update extends UpdateClass {}
