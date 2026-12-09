import { JoinType, SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import type { SerializeContext } from '../../serialize-context.js';
import { isRaw, isSelect, isTableName } from '../../type-guards.js';
import { And } from '../operators/and.js';
import type { LogicalOperator } from '../operators/logical-operator.js';
import type { Select } from '../select.js';
import type { Raw } from './raw.js';
import { TableName } from './table-name.js';

// Implementation class behind the exported `Join`; the docs are on `export interface Join`.
class JoinClass extends SqlElement {
  /** @internal */
  _joinType!: JoinType;
  /** @internal */
  _table!: TableName | Select | Raw;
  /** @internal */
  _conditions: LogicalOperator = new And();

  get _type(): SerializationType {
    return SerializationType.JOIN;
  }

  /**
   * Adds `ON` conditions. All conditions, from every call, are joined with
   * `AND`.
   *
   * @param conditions - Operator elements or {@link Raw} elements.
   * @returns This join, for chaining.
   * @throws TypeError If a condition is not valid; see {@link LogicalOperator.add}.
   *
   * @example
   * ```ts
   * Select().from('t1').join(InnerJoin('t2').on(Eq('t2.id', Field('t1.id'))));
   * // select * from t1 inner join t2 on t2.id = t1.id
   * ```
   */
  on(...conditions: SqlElement[]): this {
    this._conditions.add(...conditions);
    return this;
  }

  /**
   * Writes the clause as `<join type> join <table> [on <conditions>]`.
   * Called by `generate()`.
   *
   * @throws Error If the table is a sub-query without an alias.
   */
  _serialize(ctx: SerializeContext): string {
    const o = {
      joinType: this._joinType,
      table: this._table._serialize(ctx),
      conditions: this.__serializeConditions(ctx, this),
    };
    return ctx.serialize(this._type, o, () => {
      let out;
      switch (this._joinType) {
        case JoinType.LEFT:
          out = 'left join';
          break;
        case JoinType.LEFT_OUTER:
          out = 'left outer join';
          break;
        case JoinType.RIGHT:
          out = 'right join';
          break;
        case JoinType.RIGHT_OUTER:
          out = 'right outer join';
          break;
        case JoinType.OUTER:
          out = 'outer join';
          break;
        case JoinType.FULL_OUTER:
          out = 'full outer join';
          break;
        case JoinType.CROSS:
          out = 'cross join';
          break;
        default:
          out = 'inner join';
          break;
      }
      const lf = o.table.length > 40;
      if (isSelect(this._table)) {
        const alias = (this._table as Select)._alias;
        if (!alias) throw new Error('Alias required for sub-select in Join');
        out +=
          ' (' +
          (lf ? '\n\t' : '') +
          o.table +
          (lf ? '\n\b' : '') +
          ') ' +
          alias;
      } else out += ' ' + o.table;

      if (o.conditions) out += ' ' + o.conditions;

      return out + (lf ? '\b' : '');
    });
  }

  /** Serializes the `ON` clause, or an empty string if no conditions were added. */
  protected __serializeConditions(ctx, join: JoinClass) {
    if (join._conditions._items.length) {
      const s = join._conditions._serialize(ctx);
      return ctx.serialize(SerializationType.JOIN_CONDITIONS, s, () =>
        s ? 'on ' + s : '',
      );
    }
    return '';
  }
}

/** Call and construct signatures of {@link Join}. */
export interface JoinCtor {
  /**
   * Creates a `JOIN` clause of the given type.
   *
   * @param joinType - The kind of join.
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  new (joinType: JoinType, table: string | TableName | Select | Raw): Join;
  /**
   * Creates a `JOIN` clause of the given type.
   *
   * @param joinType - The kind of join.
   * @param table - The joined table: a `[schema.]table [alias]` string, a {@link TableName}, a {@link Raw}, or a sub-query {@link Select}. A sub-query needs an alias, set with `Select.as()`; without one `generate()` throws an `Error`.
   * @throws TypeError If `table` is not a string, `TableName`, `Select` or `Raw`.
   */
  (joinType: JoinType, table: string | TableName | Select | Raw): Join;
  /** @internal */
  prototype: Join;
}

/**
 * Creates a `JOIN` clause of any {@link JoinType}. Callable with or without `new`.
 *
 * @see {@link JoinCtor} for the parameters.
 */
export const Join = function (
  this: Join,
  joinType: JoinType,
  table: string | TableName | Select | Raw,
) {
  if (!(this instanceof Join)) return new Join(joinType, table);
  SqlElement.call(this);
  // noinspection SuspiciousTypeOfGuard
  if (!(
    isSelect(table) ||
    isRaw(table) ||
    isTableName(table) ||
    typeof table === 'string'
  )) {
    throw new TypeError(
      'Table name, select query or raw object required for Join',
    );
  }
  this._joinType = joinType;
  this._table = typeof table === 'string' ? TableName(table) : table;
  this._conditions = new And();
} as JoinCtor;

Join.prototype = JoinClass.prototype;
Join.prototype.constructor = Join;

/**
 * A `JOIN` clause of a {@link Select}, written as
 * `<join type> join <table> [on <conditions>]`.
 *
 * {@link InnerJoin}, {@link LeftJoin}, {@link LeftOuterJoin},
 * {@link RightJoin}, {@link RightOuterJoin}, {@link OuterJoin},
 * {@link FullOuterJoin} and {@link CrossJoin} create a join of a fixed type.
 * Use {@link Join} itself when the {@link JoinType} is known only at run time.
 *
 * @example
 * ```ts
 * Select().from('t1').join(Join(JoinType.LEFT, 't2'));
 * // select * from t1 left join t2, the same as LeftJoin('t2')
 * ```
 */
export interface Join extends JoinClass {}
