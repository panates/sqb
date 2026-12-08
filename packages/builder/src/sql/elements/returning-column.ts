import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { BaseField } from './base-field.js';

// The alias segment's leading whitespace is mandatory (not `*`) so the
// engine can't backtrack over the ambiguous split point between the field
// name and this group on a run of plain word characters with no real
// separator - that ambiguity is what made the previous version of this
// regex vulnerable to polynomial-time backtracking (ReDoS) on adversarial
// input.
const RETURNING_COLUMN_PATTERN = /^([a-zA-Z_]\w*)(?: +(?:as +)?(\w+))?$/;

// Implementation class behind the exported `ReturningColumn`; the docs are on `export interface ReturningColumn`.
class ReturningColumnClass extends BaseField {
  /** @internal */
  _alias!: string;

  get _type(): SerializationType {
    return SerializationType.RETURNING_COLUMN;
  }

  /**
   * Writes `field [as alias]` and records the column in
   * `ctx.returningFields`. Called by `generate()`.
   */
  _serialize(ctx: SerializeContext): string {
    const o = {
      field: this._field,
      alias: this._alias,
    };
    ctx.returningFields = ctx.returningFields || [];
    ctx.returningFields.push(o);
    return ctx.serialize(
      this._type,
      o,
      () =>
        ctx.escapeReserved(o.field) +
        (o.alias ? ' as ' + ctx.escapeReserved(o.alias) : ''),
    );
  }
}

/** Call and construct signatures of {@link ReturningColumn}. */
export interface ReturningColumnCtor {
  /**
   * Creates a `RETURNING` column.
   *
   * @param field - The column, as a `field [[as] alias]` string. A schema or table prefix is not allowed.
   * @throws TypeError If `field` is not in that format.
   */
  new (field: string): ReturningColumn;
  /**
   * Creates a `RETURNING` column.
   *
   * @param field - The column, as a `field [[as] alias]` string. A schema or table prefix is not allowed.
   * @throws TypeError If `field` is not in that format.
   */
  (field: string): ReturningColumn;
  /** @internal */
  prototype: ReturningColumn;
}

/**
 * Creates a `RETURNING` column. Callable with or without `new`.
 *
 * @see {@link ReturningColumnCtor} for the parameters.
 */
export const ReturningColumn = function (this: ReturningColumn, field: string) {
  if (!(this instanceof ReturningColumn)) return new ReturningColumn(field);
  SqlElement.call(this);
  const m = field.match(RETURNING_COLUMN_PATTERN);
  if (!m)
    throw new TypeError(`"${field}" does not match returning column format`);
  this._field = m[1];
  this._alias = m[2];
} as ReturningColumnCtor;

ReturningColumn.prototype = ReturningColumnClass.prototype;
ReturningColumn.prototype.constructor = ReturningColumn;

/**
 * A column of a `RETURNING` clause, written as `field [as alias]`. A name that
 * is a reserved word is double-quoted.
 *
 * {@link ReturningQuery.returning} turns its strings into `ReturningColumn`
 * elements, and `generate()` lists them in `GenerateResult.returningFields`.
 *
 * @example
 * ```ts
 * Insert('customers', { name: 'Jane' }).returning('id', 'name as full_name');
 * // insert into customers (name) values ('Jane') returning id, name as full_name
 * ```
 */
export interface ReturningColumn extends ReturningColumnClass {}
