import { SerializationType } from '../enums.js';
import { printArray } from '../helpers.js';
import { SerializeContext } from '../serialize-context.js';
import { ReturningColumn } from './elements/returning-column.js';
import { Query } from './query.js';

// Implementation class behind the exported `ReturningQuery`; the docs are on `export interface ReturningQuery`.
class ReturningQueryClass extends Query {
  /** @internal */
  _returningColumns?: ReturningColumn[];

  /**
   * Sets the `RETURNING` columns: the columns of each affected row that the
   * database sends back. Replaces the columns of a previous call; a call
   * with no columns clears them.
   *
   * `generate()` lists the columns in `GenerateResult.returningFields`.
   * Dialects without a `RETURNING` clause write their own form or leave it
   * out.
   *
   * @param columns - Column names, each a `field [[as] alias]` string. Falsy values are skipped.
   * @returns This query, for chaining.
   * @throws TypeError If a column is not in that format.
   *
   * @example
   * ```ts
   * const result = Insert('customers', { id: 1, name: 'aaa' })
   *   .returning('id', 'update as u1')
   *   .generate();
   * result.sql;
   * // insert into customers (id, name) values (1, 'aaa') returning id, "update" as u1
   * result.returningFields;
   * // [{ field: 'id', alias: undefined }, { field: 'update', alias: 'u1' }]
   * ```
   */
  returning(...columns: string[]): this {
    if (!columns) return this;
    // noinspection JSMismatchedCollectionQueryUpdate
    this._returningColumns = columns.length
      ? columns.reduce<ReturningColumn[]>((a, v) => {
          if (v) a.push(ReturningColumn(v));
          return a;
        }, [])
      : undefined;
    return this;
  }

  /**
   * Serializes the `RETURNING` clause, or an empty string if `.returning(...)`
   * was never called. Also records the requested fields onto
   * `ctx.returningFields` for the caller to read back off `GenerateResult`.
   */
  protected __serializeReturning(ctx: SerializeContext): string {
    if (!(this._returningColumns && this._returningColumns.length)) return '';
    const arr: string[] = [];
    ctx.returningFields = [];
    for (const t of this._returningColumns) {
      const s = t._serialize(ctx);
      /* istanbul ignore else */
      if (s) arr.push(s);
    }
    return ctx.serialize(SerializationType.RETURNING_BLOCK, arr, () => {
      const s = printArray(arr);
      return s ? 'returning ' + s : '';
    });
  }
}

/** Call and construct signatures of {@link ReturningQuery}. */
export interface ReturningQueryCtor {
  /**
   * Base constructor that {@link Insert} and {@link Update} call. Use one of
   * them instead.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  new (): ReturningQuery;
  /**
   * Base constructor that {@link Insert} and {@link Update} call. Use one of
   * them instead.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  (): ReturningQuery;
  /** @internal */
  prototype: ReturningQuery;
}

/**
 * Base of {@link Insert} and {@link Update}. Cannot be used on its own.
 *
 * @see {@link ReturningQueryCtor} for the parameters.
 */
export const ReturningQuery = function (this: ReturningQuery) {
  if (!(this instanceof ReturningQuery)) return new ReturningQuery();
  if (this.constructor === ReturningQuery) {
    throw new TypeError(
      'ReturningQuery is abstract and cannot be instantiated',
    );
  }
  Query.call(this);
} as ReturningQueryCtor;

ReturningQuery.prototype = ReturningQueryClass.prototype;
ReturningQuery.prototype.constructor = ReturningQuery;

/**
 * Base of the query builders that have a `RETURNING` clause: {@link Insert}
 * and {@link Update}.
 */
export interface ReturningQuery extends ReturningQueryClass {}
