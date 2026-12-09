import { SerializationType } from '../enums.js';
import { SerializeContext } from '../serialize-context.js';
import { Query } from './query.js';

/** The type of a {@link Union}: `'all'` for `UNION ALL`, which keeps duplicate rows. */
export type UnionQueryType = 'all';

// Implementation class behind the exported `Union`; the docs are on `export interface Union`.
class UnionClass extends Query {
  /** @internal */
  _queries!: Query[];
  /** @internal */
  _unionType?: UnionQueryType;
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.UNION_QUERY;
  }

  /**
   * Sets the alias of the union. It needs one when it is a `from()` table of
   * a {@link Select}, where it is written as `(<union>) <alias>`.
   *
   * @param alias - The alias.
   * @returns This query, for chaining.
   */
  as(alias: string): this {
    this._alias = alias;
    return this;
  }

  /** Writes the queries joined with `UNION` or `UNION ALL`. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const queries = this._queries.map(q => q._serialize(ctx));
    const q = {
      queries,
      unionType: this._unionType,
    };
    return ctx.serialize(this._type, q, () => this.__defaultSerialize(ctx, q));
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    return o.queries.join(
      o.unionType === 'all' ? '\nUNION ALL\n' : '\nUNION\n',
    );
  }
}

/** Call and construct signatures of {@link Union}. */
export interface UnionCtor {
  /**
   * Creates a `UNION` query.
   *
   * @param queries - The queries, usually {@link Select}s.
   * @param unionType - `'all'` for `UNION ALL`. Omit it for `UNION`.
   */
  new (queries: Query[], unionType?: UnionQueryType): Union;
  /**
   * Creates a `UNION` query.
   *
   * @param queries - The queries, usually {@link Select}s.
   * @param unionType - `'all'` for `UNION ALL`. Omit it for `UNION`.
   */
  (queries: Query[], unionType?: UnionQueryType): Union;
  /** @internal */
  prototype: Union;
}

/**
 * Creates a `UNION` query builder. Callable with or without `new`.
 *
 * @see {@link UnionCtor} for the parameters.
 */
export const Union = function (
  this: Union,
  queries: Query[],
  unionType?: UnionQueryType,
) {
  if (!(this instanceof Union)) return new Union(queries, unionType);
  Query.call(this);
  this._queries = queries;
  this._unionType = unionType;
} as UnionCtor;

Union.prototype = UnionClass.prototype;
Union.prototype.constructor = Union;

/**
 * A `UNION` query builder: the result rows of several queries, written one
 * after the other with `UNION` (duplicate rows removed) or `UNION ALL` between
 * them.
 *
 * Create one with {@link Union}, with or without `new`.
 *
 * @example
 * ```ts
 * const q1 = Select('id', 'name').from('table1');
 * const q2 = Select('id', 'name').from('table2');
 *
 * Union([q1, q2]).generate().sql;
 * // select id, name from table1 UNION select id, name from table2
 *
 * Union([q1, q2], 'all').generate().sql;
 * // select id, name from table1 UNION ALL select id, name from table2
 *
 * Select('u.id').from(Union([q1, q2]).as('u')).generate().sql;
 * // select u.id from (select id, name from table1 UNION select id, name from table2) u
 * ```
 */
export interface Union extends UnionClass {}
