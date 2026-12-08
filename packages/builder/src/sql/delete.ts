import { SerializationType } from '../enums.js';
import { SerializeContext } from '../serialize-context.js';
import { isRaw, isSqlElement } from '../type-guards.js';
import { Raw } from './elements/raw.js';
import { TableName } from './elements/table-name.js';
import { And } from './operators/and.js';
import { LogicalOperator } from './operators/logical-operator.js';
import { Query } from './query.js';

// Implementation class behind the exported `Delete`; the docs are on `export interface Delete`.
class DeleteClass extends Query {
  /** @internal */
  _table!: TableName | Raw;
  /** @internal */
  _where?: LogicalOperator;

  get _type(): SerializationType {
    return SerializationType.DELETE_QUERY;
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

  /** Writes the `delete from ...` statement. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const o = {
      table: this._table._serialize(ctx),
      where: this._serializeWhere(ctx),
    };
    return ctx.serialize(this._type, o, () => this.__defaultSerialize(ctx, o));
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    return 'delete from ' + o.table + (o.where ? '\n' + o.where : '');
  }

  /**
   * Serializes the `WHERE` clause, or an empty string if none was set.
   * @internal
   */
  _serializeWhere(ctx: SerializeContext): string {
    if (!this._where) return '';
    const s = this._where._serialize(ctx);
    return ctx.serialize(SerializationType.CONDITIONS_BLOCK, s, () =>
      /* istanbul ignore next */
      s ? 'where ' + s : '',
    );
  }
}

/** Call and construct signatures of {@link Delete}. */
export interface DeleteCtor {
  /**
   * Creates a `DELETE` query.
   *
   * @param tableName - The table, as a `[schema.]table [alias]` string, a {@link TableName} or a {@link Raw}.
   * @throws TypeError If `tableName` is not a non-empty string, a `TableName` or a `Raw`.
   */
  new (tableName: string | TableName | Raw): Delete;
  /**
   * Creates a `DELETE` query.
   *
   * @param tableName - The table, as a `[schema.]table [alias]` string, a {@link TableName} or a {@link Raw}.
   * @throws TypeError If `tableName` is not a non-empty string, a `TableName` or a `Raw`.
   */
  (tableName: string | TableName | Raw): Delete;
  /** @internal */
  prototype: Delete;
}

/**
 * Creates a `DELETE` query builder. Callable with or without `new`.
 *
 * @see {@link DeleteCtor} for the parameters.
 */
export const Delete = function (
  this: Delete,
  tableName: string | TableName | Raw,
) {
  if (!(this instanceof Delete)) return new Delete(tableName);
  Query.call(this);
  if (!(
    tableName &&
    (isSqlElement(tableName, SerializationType.TABLE_NAME) ||
      typeof tableName === 'string' ||
      isRaw(tableName))
  )) {
    throw new TypeError(
      'String or Raw instance required as first argument (tableName) for Delete',
    );
  }
  this._table = isSqlElement(tableName, SerializationType.TABLE_NAME)
    ? tableName
    : typeof tableName === 'string'
      ? TableName(tableName)
      : tableName;
} as DeleteCtor;

Delete.prototype = DeleteClass.prototype;
Delete.prototype.constructor = Delete;

/**
 * A `DELETE` query builder, written as `delete from <table> [where ...]`.
 * Without conditions it deletes every row of the table.
 *
 * Create one with {@link Delete}, with or without `new`.
 *
 * @example
 * ```ts
 * Delete('customers').where(Eq('id', 1)).generate().sql;
 * // delete from customers where id = 1
 * ```
 */
export interface Delete extends DeleteClass {}
