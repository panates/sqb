import { EventEmitter } from 'events';
import flattenText from 'putil-flattentext';
import merge from 'putil-merge';
import { restoreLiterals } from '../literal-guard.js';
import { SqlElement } from '../serializable.js';
import { SerializeContext } from '../serialize-context.js';
import type { GenerateOptions, GenerateResult } from '../types.js';

declare interface QueryClass extends EventEmitter {}

// Implementation class behind the exported `Query`; the docs are on `export interface Query`.
// Implementation class behind the exported `Query`; the docs are on `export interface Query`.
class QueryClass extends SqlElement {
  declare protected _comment: Query.Comment[];
  declare protected _params?: Record<string, any>;

  /**
   * Generates the SQL text of the query.
   *
   * The dialect named in `options.dialect` is used only when its package,
   * such as `@sqb/postgres-dialect`, has been imported; otherwise the
   * generic SQL is written.
   *
   * @param options - The dialect, formatting and parameter options.
   * @returns The SQL text, the bind parameters, and the `RETURNING` columns.
   * @throws TypeError If a sub-query in the column list or in `from()` has no alias.
   * @throws Error If a sub-query used as a join table has no alias.
   *
   * @example
   * ```ts
   * import '@sqb/postgres-dialect';
   * import { Select } from '@sqb/builder';
   *
   * const { sql, params } = Select('id')
   *   .from('customers')
   *   .generate({ dialect: 'postgres' });
   * ```
   */
  generate(options?: GenerateOptions): GenerateResult {
    const ctx = new SerializeContext(this, options);
    if (this._params) ctx.params = { ...ctx.params, ...this._params };
    ctx.orgParams = { ...ctx.params };
    ctx.serializeHooks = this.listeners('serialize');

    /* generate output */
    let sql = this._serialize(ctx);
    sql = restoreLiterals(flattenText(sql, { noWrap: !ctx.prettyPrint }));
    if (this._comment.length) {
      const comment = this._comment
        .filter(
          x =>
            !ctx.dialect ||
            !x.dialect?.length ||
            x.dialect.includes(ctx.dialect),
        )
        .map(x => x.comment.replace(/\n/g, '\n  '))
        .join('\n');
      if (comment) {
        sql = `/*${comment}*/\n${sql}`;
      }
    }
    return {
      sql,
      params: ctx.preparedParams,
      paramOptions: ctx.paramOptions,
      returningFields: ctx.returningFields,
    };
  }

  /**
   * Sets the values of the {@link Param} placeholders of the query.
   *
   * Each call replaces the object set by the previous call. At `generate()`
   * time these values are merged over `generate({ params })`, so a key set
   * here wins over the same key passed to `generate()`.
   *
   * @param obj - Parameter values, keyed by parameter name.
   * @returns This query, for chaining.
   * @throws TypeError If `obj` is an array or not an object.
   *
   * @example
   * ```ts
   * Insert('customers', { id: Param('id'), name: Param('name') })
   *   .values({ id: 1, name: 'Abc' })
   *   .generate().sql;
   * // insert into customers (id, name) values (:id, :name)
   * ```
   */
  values(obj: any): this {
    if (typeof obj !== 'object' || Array.isArray(obj))
      throw new TypeError('Invalid argument');
    this._params = obj;
    return this;
  }

  /**
   * Adds a comment, written as a `/*...*\/` block before the SQL text. The
   * comments of every call are written in one block, one per line.
   *
   * @param args - The comment text and, optionally, the dialects it is for. A
   * comment with dialects is written only when `generate()` names one of
   * them; when `generate()` is called without a dialect, every comment is
   * written.
   * @returns This query, for chaining.
   */
  comment(args: Query.Comment): this;
  /**
   * Adds a comment, written as a `/*...*\/` block before the SQL text. The
   * comments of every call are written in one block, one per line.
   *
   * @param text - The comment text.
   * @param dialect - The dialects the comment is for. Omit it for every
   * dialect. A comment with dialects is written only when `generate()` names
   * one of them; when `generate()` is called without a dialect, every comment
   * is written.
   * @returns This query, for chaining.
   *
   * @example
   * ```ts
   * Select().from('customers').comment('Only active rows').generate().sql;
   * // /*Only active rows*\/
   * // select * from customers
   * ```
   */
  comment(text: string, dialect?: string[]): this;
  comment(arg0: any, dialect?: string[]): this {
    if (typeof arg0 === 'string')
      this._comment.push({
        comment: arg0,
        dialect: Array.isArray(dialect) ? dialect : undefined,
      });
    else if (typeof arg0 === 'object' && typeof arg0.comment === 'string')
      this._comment.push({
        comment: arg0.comment,
        dialect: Array.isArray(arg0.dialect) ? arg0.dialect : undefined,
      });
    return this;
  }
}

/** Call and construct signatures of {@link Query}. */
export interface QueryCtor {
  /**
   * Base constructor that the query builders call. Use {@link Select},
   * {@link Insert}, {@link Update}, {@link Delete} or {@link Union} instead.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  new (): Query;
  /**
   * Base constructor that the query builders call. Use {@link Select},
   * {@link Insert}, {@link Update}, {@link Delete} or {@link Union} instead.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  (): Query;
  /** @internal */
  prototype: Query;
}

/**
 * Base of every query builder. Cannot be used on its own.
 *
 * @see {@link QueryCtor} for the parameters.
 */
export const Query = function (this: Query) {
  if (!(this instanceof Query)) return new Query();
  if (this.constructor === Query) {
    throw new TypeError('Query is abstract and cannot be instantiated');
  }
  SqlElement.call(this);
  EventEmitter.call(this);
  this._comment = [];
} as QueryCtor;

Query.prototype = QueryClass.prototype;
merge(Query.prototype, EventEmitter.prototype, { descriptor: true });
Query.prototype.constructor = Query;

/**
 * Base of every query builder: {@link Select}, {@link Insert},
 * {@link Update}, {@link Delete} and {@link Union}.
 *
 * It gives them {@link Query.generate | generate()},
 * {@link Query.values | values()} and {@link Query.comment | comment()}. A query
 * is also a Node.js `EventEmitter`. Listeners of its `'serialize'` event are
 * called for every part of the query while it is generated, with the arguments
 * of a {@link SerializeFunction}; the first one that returns a string replaces
 * that part. `@sqb/connect` uses the `'fetch'` event.
 */
export interface Query extends QueryClass, EventEmitter {}

export namespace Query {
  /** A single SQL comment attached via {@link Query.comment}. */
  export interface Comment {
    /** The comment text. */
    comment: string;
    /** Restricts the comment to these dialects; omitted means all dialects. */
    dialect?: string[];
  }
}
