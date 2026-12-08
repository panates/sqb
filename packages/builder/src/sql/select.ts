import { splitString } from 'fast-tokenizer';
import { coerceToInt } from 'putil-varhelpers';
import { SerializationType } from '../enums.js';
import { printArray } from '../helpers.js';
import { SqlElement } from '../serializable.js';
import { SerializeContext } from '../serialize-context.js';
import { isJoin, isSelect, isTableName } from '../type-guards.js';
import { Field } from './elements/field.js';
import { GroupColumn } from './elements/group-column.js';
import { Join } from './elements/join.js';
import { OrderColumn } from './elements/order-column.js';
import { Raw } from './elements/raw.js';
import { TableName } from './elements/table-name.js';
import { And } from './operators/and.js';
import { LogicalOperator } from './operators/logical-operator.js';
import { Query } from './query.js';
import type { Union } from './union.js';

// Implementation class behind the exported `Select`; the docs are on `export interface Select`.
class SelectClass extends Query {
  /** @internal */
  _tables?: SqlElement[];
  /** @internal */
  _columns?: SqlElement[];
  /** @internal */
  _joins?: Join[];
  /** @internal */
  _where?: LogicalOperator;
  /** @internal */
  _groupBy?: (GroupColumn | SqlElement)[];
  /** @internal */
  _orderBy?: (OrderColumn | SqlElement)[];
  /** @internal */
  _limit?: number;
  /** @internal */
  _offset?: number;
  /** @internal */
  _alias?: string;
  /** @internal */
  _distinct?: boolean;

  get _type(): SerializationType {
    return SerializationType.SELECT_QUERY;
  }

  /**
   * Adds columns to the column list. With no columns the query selects `*`.
   *
   * @param column - Column strings, arrays of them, or SQL elements such as
   * {@link Field}, {@link Count} or a sub-query {@link Select}. A string may
   * hold several columns separated by commas, each in the {@link Field}
   * format, such as `'id, name as n'`. Falsy values are skipped.
   * @returns This query, for chaining.
   * @throws TypeError If a column string is not in the `Field` format.
   *
   * @example
   * ```ts
   * Select().addColumn('id', 'given_name family_name');
   * Select().addColumn(['id', 'name']); // same as addColumn('id', 'name')
   * Select().addColumn('id, given_name, gender'); // three columns
   * ```
   */
  addColumn(...column: (string | string[] | SqlElement)[]): this {
    const self = this;
    this._columns = this._columns || [];
    for (const arg of column) {
      if (!arg) continue;
      if (Array.isArray(arg)) self.addColumn(...arg);
      else {
        if (typeof arg === 'string') {
          const items = splitString(arg, {
            brackets: true,
            delimiters: ',',
            quotes: true,
            keepQuotes: true,
            keepBrackets: true,
          });
          items.forEach(item => {
            this._columns!.push(Field(item));
          });
        } else this._columns.push(arg);
      }
    }
    return this;
  }

  /**
   * Sets the tables of the `FROM` clause. Replaces the tables of a previous
   * call.
   *
   * @param table - Table strings in the {@link TableName} format
   * (`[schema.]table [[as] alias]`), {@link TableName} or {@link Raw}
   * elements, sub-query {@link Select}s, or {@link Union}s. A sub-query or a
   * union is written in parentheses and needs an alias, set with
   * {@link Select.as | as()} or {@link Union.as | as()}; without one
   * `generate()` throws a `TypeError`. Falsy values are skipped.
   * @returns This query, for chaining.
   * @throws TypeError If a table string is not in the `TableName` format.
   *
   * @example
   * ```ts
   * Select().from('customers');
   * Select().from('schema1.customers c', Raw('LATERAL func()'));
   * ```
   */
  from(...table: (string | TableName | Raw | Select | Union)[]): this {
    this._tables = [];
    for (const arg of table) {
      if (!arg) continue;
      this._tables.push(
        isTableName(arg)
          ? arg
          : typeof arg === 'string'
            ? new TableName(arg)
            : arg,
      );
    }
    return this;
  }

  /**
   * Adds `JOIN` clauses, such as {@link InnerJoin} or {@link LeftJoin}, after
   * the joins of previous calls.
   *
   * @param join - The joins. Falsy values are skipped.
   * @returns This query, for chaining.
   * @throws TypeError If an argument is not a {@link Join}.
   *
   * @example
   * ```ts
   * Select().from('t1').join(InnerJoin('t2').on(Eq('t2.id', Field('t1.id'))));
   * // select * from t1 inner join t2 on t2.id = t1.id
   * ```
   */
  join(...join: Join[]): this {
    this._joins = this._joins || [];
    for (const arg of join) {
      if (!arg) continue;
      if (!isJoin(arg)) throw new TypeError('Join statement required');
      this._joins.push(arg);
    }
    return this;
  }

  /**
   * Adds conditions to the `WHERE` clause. All conditions, from every call,
   * are joined with `AND`.
   *
   * @param condition - Operator elements, {@link Raw} elements, or
   * plain-object conditions such as `{ 'age >': 18 }`. See
   * {@link LogicalOperator} for the object form.
   * @returns This query, for chaining.
   * @throws TypeError If a condition is not valid or names an unknown operator; see {@link LogicalOperator.add}.
   *
   * @example
   * ```ts
   * Select().from('customers').where(Eq('active', true)).where({ country: 'US' });
   * // select * from customers where active = true and country = 'US'
   * ```
   */
  where(...condition: (SqlElement | Object)[]): this {
    this._where = this._where || new And();
    this._where.add(...condition);
    return this;
  }

  /**
   * Adds columns to the `GROUP BY` clause.
   *
   * @param field - Column strings in the {@link GroupColumn} format, or SQL elements. Falsy values are skipped.
   * @returns This query, for chaining.
   * @throws TypeError If a string is not in the `GroupColumn` format.
   */
  groupBy(...field: (string | SqlElement)[]): this {
    this._groupBy = this._groupBy || [];
    for (const arg of field) {
      if (!arg) continue;
      this._groupBy.push(typeof arg === 'string' ? new GroupColumn(arg) : arg);
    }
    return this;
  }

  /**
   * Adds columns to the `ORDER BY` clause.
   *
   * @param field - Column strings in the {@link OrderColumn} format, or SQL
   * elements. A leading `-`, or a trailing `desc`, `dsc` or `descending`,
   * sorts descending. Falsy values are skipped.
   * @returns This query, for chaining.
   * @throws TypeError If a string is not in the `OrderColumn` format.
   *
   * @example
   * ```ts
   * Select().from('customers').orderBy('-created_at', 'name asc');
   * // select * from customers order by created_at desc, name
   * ```
   */
  orderBy(...field: (string | SqlElement)[]): this {
    this._orderBy = this._orderBy || [];
    for (const arg of field) {
      if (!arg) continue;
      this._orderBy.push(typeof arg === 'string' ? new OrderColumn(arg) : arg);
    }
    return this;
  }

  /**
   * Sets the alias of the query. A sub-query needs one when it is a column,
   * a `from()` table or a join table.
   *
   * @param alias - The alias.
   * @returns This query, for chaining.
   */
  as(alias: string): this {
    this._alias = alias;
    return this;
  }

  /**
   * Sets the maximum number of rows. Only a dialect writes it, in its own
   * form (`LIMIT`, `FETCH FIRST`, ...); without a dialect it is left out.
   *
   * @param limit - The row count, converted to an integer.
   * @returns This query, for chaining.
   */
  limit(limit: number): this {
    this._limit = coerceToInt(limit);
    return this;
  }

  /**
   * Sets the number of rows to skip. Only a dialect writes it, in its own
   * form; without a dialect it is left out.
   *
   * @param offset - The row count, converted to an integer.
   * @returns This query, for chaining.
   */
  offset(offset: number): this {
    this._offset = coerceToInt(offset);
    return this;
  }

  /**
   * Makes the query `SELECT DISTINCT`.
   *
   * @returns This query, for chaining.
   */
  distinct(): this {
    this._distinct = true;
    return this;
  }

  /**
   * Adds a listener for the `'fetch'` event. The builder never emits it;
   * `@sqb/connect` calls the listener once for each fetched row when it runs
   * the query.
   *
   * @param listener - The listener.
   * @returns This query, for chaining.
   */
  onFetch(listener: (...args: any[]) => void): this {
    this.on('fetch', listener);
    return this;
  }

  /**
   * Adds a one-time listener for the `'fetch'` event; see {@link Select.onFetch}.
   *
   * @param listener - The listener.
   * @returns This query, for chaining.
   */
  onceFetch(listener: (...args: any[]) => void): this {
    this.once('fetch', listener);
    return this;
  }

  /**
   * Writes the `select ...` statement. Called by `generate()`.
   *
   * @throws TypeError If a sub-query in the column list or in `from()` has no alias.
   */
  _serialize(ctx: SerializeContext): string {
    const o = {
      query: this,
      columns: this.__serializeSelectColumns(ctx),
      from: this.__serializeFrom(ctx),
      join: this.__serializeJoins(ctx),
      where: this.__serializeWhere(ctx),
      groupBy: this.__serializeGroupColumns(ctx),
      orderBy: this.__serializeOrderColumns(ctx),
      limit: this._limit,
      offset: this._offset,
      optimizerHint: '',
    };

    return ctx.serialize(this._type, o, () => {
      let out = 'select';
      if (this._distinct) out += ' distinct';
      if (o.optimizerHint) out += ' ' + o.optimizerHint;
      // columns part
      /* istanbul ignore else */
      if (o.columns) {
        out +=
          o.columns.indexOf('\n') >= 0
            ? '\n\t' + o.columns + '\b'
            : ' ' + o.columns;
      }

      // from part
      if (o.from) {
        out +=
          (o.columns.length > 60 || o.columns.indexOf('\n') >= 0 ? '\n' : ' ') +
          o.from;
      }

      // join part
      if (o.join) out += '\n' + o.join;

      // where part
      if (o.where) out += '\n' + o.where;

      // group by part
      if (o.groupBy) out += '\n' + o.groupBy;

      // order by part
      if (o.orderBy) out += '\n' + o.orderBy;

      return out;
    });
  }

  /** Serializes the `SELECT` column list (`* ` if none were added). */
  protected __serializeSelectColumns(ctx: SerializeContext): string {
    const arr: string[] = [];
    if (this._columns) {
      for (const t of this._columns) {
        const s = ctx.anyToSQL(t);
        // t._serialize(ctx);
        if (s) {
          if (isSelect(t)) {
            if (!t._alias)
              throw new TypeError('Alias required for sub-select in columns');
            arr.push(s + ' ' + t._alias);
          } else arr.push(s);
        }
      }
    }
    return ctx.serialize(
      SerializationType.SELECT_QUERY_COLUMNS,
      arr,
      () => printArray(arr) || '*',
    );
  }

  /** Serializes the `FROM` clause, requiring an alias on any sub-select table. */
  protected __serializeFrom(ctx: SerializeContext): string {
    const arr: { text: string; source: any }[] = [];
    if (this._tables) {
      for (const t of this._tables) {
        const s = t._serialize(ctx);
        /* istanbul ignore else */
        if (s) {
          if (isSelect(t) || t._type === SerializationType.UNION_QUERY) {
            const alias = (t as Select | Union)._alias;
            if (!alias)
              throw new TypeError(
                isSelect(t)
                  ? 'Alias required for sub-select in "from"'
                  : 'Alias required for union in "from"',
              );
            arr.push({
              source: t,
              text: '\n\t(' + s + ') ' + alias,
            });
          } else
            arr.push({
              source: t,
              text: s,
            });
        }
      }
    }
    return ctx.serialize(SerializationType.SELECT_QUERY_FROM, arr, () => {
      const s = arr.map(x => x.text).join(',');
      return s ? 'from' + (s.substring(0, 1) !== '\n' ? ' ' : '') + s : '';
    });
  }

  /** Serializes all `JOIN` clauses, one per line. */
  protected __serializeJoins(ctx: SerializeContext): string {
    const arr: string[] = [];
    if (this._joins) {
      for (const t of this._joins) {
        const s = t._serialize(ctx);
        /* istanbul ignore else */
        if (s) arr.push(s);
      }
    }
    return ctx.serialize(SerializationType.SELECT_QUERY_JOIN, arr, () =>
      arr.join('\n'),
    );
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

  /** Serializes the `GROUP BY` clause, or an empty string if none was set. */
  protected __serializeGroupColumns(ctx: SerializeContext): string {
    const arr: string[] = [];
    if (this._groupBy) {
      for (const t of this._groupBy) {
        const s = t._serialize(ctx);
        /* istanbul ignore else */
        if (s) arr.push(s);
      }
    }
    return ctx.serialize(SerializationType.SELECT_QUERY_GROUPBY, arr, () => {
      const s = printArray(arr);
      return s ? 'group by ' + s : '';
    });
  }

  /** Serializes the `ORDER BY` clause, or an empty string if none was set. */
  protected __serializeOrderColumns(ctx: SerializeContext): string {
    const arr: string[] = [];
    if (this._orderBy) {
      for (const t of this._orderBy) {
        const s = t._serialize(ctx);
        /* istanbul ignore else */
        if (s) arr.push(s);
      }
    }
    return ctx.serialize(SerializationType.SELECT_QUERY_ORDERBY, arr, () => {
      const s = printArray(arr);
      return s ? 'order by ' + s : '';
    });
  }
}

/** Call and construct signatures of {@link Select}. */
export interface SelectCtor {
  /**
   * Creates a `SELECT` query.
   *
   * @param column - The first columns; see {@link Select.addColumn} for the accepted forms. They can also be added later.
   * @throws TypeError If a column string is not in the {@link Field} format.
   */
  new (...column: (string | string[] | SqlElement)[]): Select;
  /**
   * Creates a `SELECT` query.
   *
   * @param column - The first columns; see {@link Select.addColumn} for the accepted forms. They can also be added later.
   * @throws TypeError If a column string is not in the {@link Field} format.
   */
  (...column: (string | string[] | SqlElement)[]): Select;
  /** @internal */
  prototype: Select;
}

/**
 * Creates a `SELECT` query builder. Callable with or without `new`.
 *
 * @see {@link SelectCtor} for the parameters.
 */
export const Select = function (
  this: Select,
  ...column: (string | string[] | SqlElement)[]
) {
  if (!(this instanceof Select)) return new Select(...column);
  Query.call(this);
  if (column.length) this.addColumn(...column);
} as SelectCtor;

Select.prototype = SelectClass.prototype;
Select.prototype.constructor = Select;

/**
 * A `SELECT` query builder.
 *
 * Build the query with {@link Select.addColumn | addColumn()},
 * {@link Select.from | from()}, {@link Select.join | join()},
 * {@link Select.where | where()}, {@link Select.groupBy | groupBy()},
 * {@link Select.orderBy | orderBy()}, {@link Select.limit | limit()} and
 * {@link Select.offset | offset()}, then call {@link Query.generate | generate()}.
 * With no columns the query selects `*`.
 *
 * A `Select` can also be a sub-query: a column, a `from()` table, a join table,
 * or an operand of a comparison. As a column, a `from()` table or a join table
 * it needs an alias, set with {@link Select.as | as()}.
 *
 * Create one with {@link Select}, with or without `new`.
 *
 * @example
 * ```ts
 * Select('id', 'name')
 *   .from('customers')
 *   .where({ active: true, 'age >': 18 })
 *   .orderBy('name')
 *   .generate().sql;
 * // select id, name from customers where active = true and age > 18 order by name
 * ```
 */
export interface Select extends SelectClass {}
