import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

// Implementation class behind the exported `TableName`; the docs are on `export interface TableName`.
class TableNameClass extends SqlElement {
  /** The schema name, if the reference was qualified with one. */
  schema?: string;
  /** The bare table name. */
  table?: string;
  /** The table's alias, if any. */
  alias?: string;
  /** Optimizer hints for the table. Only a dialect serializer writes them; without one they are left out. */
  optimizerHint?: TableName.OptimizerHint[];

  get _type(): SerializationType {
    return SerializationType.TABLE_NAME;
  }

  /** Writes `[schema.]table [alias]`. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    return ctx.serialize(
      this._type,
      {
        schema: this.schema,
        table: this.table,
        alias: this.alias,
        optimizerHint: this.optimizerHint,
      },
      () =>
        (this.schema ? this.schema + '.' : '') +
        this.table +
        (this.alias ? ' ' + this.alias : ''),
    );
  }
}

/** Call and construct signatures of {@link TableName}. */
export interface TableNameCtor {
  /**
   * Creates a table reference.
   *
   * @param tableName - A `[schema.]table [[as] alias]` string, or a {@link TableName.Args} object.
   * @throws TypeError If the string is not in that format.
   */
  new (tableName: string | TableName.Args): TableName;
  /**
   * Creates a table reference.
   *
   * @param tableName - A `[schema.]table [[as] alias]` string, or a {@link TableName.Args} object.
   * @throws TypeError If the string is not in that format.
   */
  (tableName: string | TableName.Args): TableName;
  /** @internal */
  prototype: TableName;
}

/**
 * Creates a table reference. Callable with or without `new`.
 *
 * @see {@link TableNameCtor} for the parameters.
 */
export const TableName = function (
  this: TableName,
  tableName: string | TableName.Args,
) {
  if (!(this instanceof TableName)) return new TableName(tableName);
  SqlElement.call(this);
  if (typeof tableName === 'string') {
    // The alias segment's leading whitespace is mandatory (not `*`) so the
    // engine can't backtrack over the ambiguous split point between the
    // table-name group and this one on a run of plain word characters with
    // no real separator - that ambiguity is what made the previous version
    // of this regex vulnerable to polynomial-time backtracking (ReDoS) on
    // adversarial input.
    const m = tableName.match(
      /^(?:([a-zA-Z][\w$]*)\.)? *([a-zA-Z][\w$]*)(?: +(?:as +)?(\w+))? *$/,
    );
    if (!m)
      throw new TypeError(`(${tableName}) does not match table name format`);
    if (m[1]) this.schema = m[1];
    if (m[2]) this.table = m[2];
    if (m[3]) this.alias = m[3];
  } else {
    this.schema = tableName.schema;
    this.table = tableName.table;
    this.alias = tableName.alias;
    if (tableName.optimizerHint) {
      const hints = Array.isArray(tableName.optimizerHint)
        ? tableName.optimizerHint
        : [tableName.optimizerHint];
      this.optimizerHint = [];
      for (const h of hints) {
        if (h && typeof h === 'object') {
          this.optimizerHint.push({
            hint: String(h.hint),
            dialect: Array.isArray(h.dialect) ? h.dialect : undefined,
          });
        } else {
          this.optimizerHint.push({
            hint: String(h),
          });
        }
      }
    }
  }
} as TableNameCtor;

TableName.prototype = TableNameClass.prototype;
TableName.prototype.constructor = TableName;

/**
 * A table reference, written as `[schema.]table [alias]`. Used in `FROM` and
 * `JOIN` clauses and as the target of {@link Insert}, {@link Update} and
 * {@link Delete}.
 *
 * The table strings that the query builders take are turned into `TableName`
 * elements. Create one yourself with {@link TableName}, with or without
 * `new`, to pass an optimizer hint.
 *
 * @example
 * ```ts
 * TableName('customers');
 * TableName('sales.customers c'); // schema "sales", table "customers", alias "c"
 * TableName({ schema: 'sales', table: 'customers', alias: 'c' });
 *
 * Select().from('sales.customers c').generate().sql;
 * // select * from sales.customers c
 * ```
 */
export interface TableName extends TableNameClass {}

export namespace TableName {
  /** An optimizer hint of a table reference. */
  export interface OptimizerHint {
    /** The hint text. */
    hint: string;
    /** Restricts the hint to these dialects; omitted means all dialects. */
    dialect?: string[];
  }

  /** The object form of the {@link TableName} argument. */
  export interface Args {
    /** The schema name, if qualified. */
    schema?: string;
    /** The bare table name. */
    table: string;
    /** The table's alias, if any. */
    alias?: string;
    /**
     * Optimizer hints: a string, which applies to every dialect, a
     * `{ hint, dialect? }` object, or an array of either.
     */
    optimizerHint?: string | string[] | OptimizerHint | OptimizerHint[];
  }
}
