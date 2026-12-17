import type { SqlElement, TableName } from '@sqb/builder';
import { AsyncEventEmitter } from 'node-events-async';
import type { PartialDTO, PatchDTO, StrictOmit, Type } from 'ts-gems';
import { FieldInfoMap } from '../client/field-info-map.js';
import type { SqbClient } from '../client/sqb-client.js';
import type { SqbConnection } from '../client/sqb-connection.js';
import type { QueryRequest, TransactionFunction } from '../client/types.js';
import { CountCommand } from './commands/count.command.js';
import { CreateCommand } from './commands/create.command.js';
import { DeleteCommand } from './commands/delete.command.js';
import { FindCommand } from './commands/find.command.js';
import { UpdateCommand } from './commands/update.command.js';
import type {
  CheckedOptions,
  EntityFilterInput,
  EntityProjectionField,
  EntitySortField,
  ProjectedResult,
} from './entity-path.type.js';
import { EntityMetadata } from './model/entity-metadata.js';
import { extractKeyValues } from './util/extract-keyvalues.js';

/** Options controlling which fields a `create`/`find`/`update` operation returns. */
interface Projection<T = any> {
  /**
   * The fields to return. A dotted path selects inside an embedded or
   * associated field.
   * - If any item is a plain name, only the listed fields are returned.
   * - If every item has a sign, the default fields are returned, plus each
   *   `+name` (also an `exclusive` field) and minus each `-name`.
   *
   * Without a projection, every field that is not `exclusive` or `hidden`
   * is returned, associations included. A `hidden` field is never returned.
   */
  projection?: EntityProjectionField<T> | readonly EntityProjectionField<T>[];
}

/** Options controlling which rows an operation applies to. */
interface Filtering<T = any> {
  /**
   * Which rows the operation applies to: `@sqb/builder` operators,
   * plain-object conditions ({@link EntityFilter}), or an array of both
   * (combined with AND).
   */
  filter?: EntityFilterInput<T>;
  /** Values for the parameters (`Param('name')`) used in `filter`. */
  params?: any;
}

/** Option types accepted by {@link Repository}'s methods. */
export namespace Repository {
  /** A SQL comment for {@link Repository.CommandOptions.comment}, optionally limited to some dialects. */
  export type QueryComment = {
    /** The comment text. */
    comment: string;
    /** The dialects to add the comment for. Omitted means all dialects. */
    dialect?: string[];
  };

  /**
   * Called once for each result row while a find method converts it into
   * an entity object.
   *
   * @param fields - Field metadata of the result.
   * @param row - The raw row (values in column order).
   * @param obj - The object built from the row.
   */
  export type TransformRowFunction = (
    fields: FieldInfoMap,
    row: object,
    obj: object,
  ) => void;

  /** Options shared by every {@link Repository} command. */
  export interface CommandOptions {
    /**
     * Runs the command on this connection instead of taking one from the
     * pool, for example to run it inside a transaction. The connection is
     * not released afterward.
     */
    connection?: SqbConnection;
    /**
     * Generates indented, multi-line SQL for the statement this call runs.
     * The extra queries that load to-many associations for the find
     * methods use `ClientDefaults.prettyPrint` instead.
     */
    prettyPrint?: boolean;
    /**
     * SQL comments to add before the generated statement. Use the object
     * form to limit a comment to some dialects.
     */
    comment?: string | string[] | QueryComment | QueryComment[];
    /**
     * Optimizer hints for the main table of the generated statement
     * (`TableName.OptimizerHint` from `@sqb/builder`). Not used by `create`.
     */
    optimizerHint?:
      string | string[] | TableName.OptimizerHint | TableName.OptimizerHint[];
  }

  /** Options for {@link Repository.create}/{@link Repository.createOnly}. */
  export interface CreateOptions<T = any>
    extends CommandOptions, Projection<T> {}

  /** Options for {@link Repository.count}. */
  export interface CountOptions<T = any> extends CommandOptions, Filtering<T> {}

  /** Options for {@link Repository.exists}/{@link Repository.existsOne}. */
  export interface ExistsOptions<T = any>
    extends CommandOptions, Filtering<T> {}

  /** Options for {@link Repository.delete}. */
  export interface DeleteOptions<T = any>
    extends CommandOptions, Filtering<T> {}

  /** Options for {@link Repository.deleteMany}. */
  export interface DeleteManyOptions<T = any>
    extends CommandOptions, Filtering<T> {}

  /** Options for {@link Repository.findById}. */
  export interface FindOptions<T = any>
    extends CommandOptions, Projection<T>, Filtering<T> {}

  /** Options for {@link Repository.findOne}. */
  export interface FindOneOptions<T = any> extends FindOptions<T> {
    /**
     * What to sort by: an entity field path, where a leading `-` sorts
     * descending and `+` or no prefix ascending, or an SQL element, which
     * is written into `ORDER BY` as it serializes. Wrap an element in
     * {@link Asc} or {@link Desc} to give it a direction; the main table's
     * alias is `T`, the same one a filter uses.
     */
    sort?: readonly (EntitySortField<T> | SqlElement)[];
    /** Number of matching rows to skip before returning results. */
    offset?: number;
  }

  /** Options for {@link Repository.findMany}. */
  export interface FindManyOptions<T = any> extends FindOneOptions<T> {
    /** Maximum number of rows to return. */
    limit?: number;
    /** Adds `DISTINCT` to the generated query. */
    distinct?: boolean;
    /**
     * The most rows a to-many association's sub-query may return for the
     * whole result before the call throws. Default: 100000.
     */
    maxEagerFetch?: number;
    /**
     * How many levels of nested to-many associations are loaded. Deeper
     * levels are left out, with no error. Default: 5.
     */
    maxSubQueries?: number;
    /** Called for each row with the raw row and the object built from it. */
    onTransformRow?: TransformRowFunction;
  }

  /** Options for {@link Repository.update}. */
  export interface UpdateOptions<T = any>
    extends CommandOptions, Projection<T>, Filtering<T> {}

  /** Options for {@link Repository.updateOnly}. */
  export interface UpdateOnlyOptions<T = any>
    extends CommandOptions, Filtering<T> {}

  /** Options for {@link Repository.updateMany}. */
  export interface UpdateManyOptions<T = any>
    extends CommandOptions, Filtering<T> {}
}

/** Events emitted by a {@link Repository}. */
export interface RepositoryEvents {
  /**
   * Never emitted.
   *
   * @deprecated Listen for `execute` on the `SqbClient` or `SqbConnection` instead. Will be removed in 7.0.0.
   */
  execute: (request: QueryRequest) => void;
  /**
   * Never emitted.
   *
   * @deprecated Catch the rejected promise of the repository call, or listen for `error` on the `SqbClient` or `SqbConnection` instead. Will be removed in 7.0.0.
   */
  error: (error: Error) => void;
  /**
   * Emitted when the repository takes a connection from the pool for a
   * call. Only for a repository created from a `SqbClient`, and only when
   * no `options.connection` is given.
   */
  acquire: (connection: SqbConnection) => Promise<void>;
}

/**
 * Reads and writes the rows of one `@Entity` class. It builds the SELECT,
 * INSERT, UPDATE and DELETE statements with `@sqb/builder` and converts
 * rows into entity objects.
 *
 * Get one from `SqbClient.getRepository()` or
 * `SqbConnection.getRepository()`. A repository from a client takes a
 * connection from the pool for each call; one from a connection runs every
 * call on that connection. `options.connection` overrides both for one
 * call.
 *
 * Methods take their options as a type parameter `O`. `CheckedOptions`
 * rejects unknown field names in `projection`, `sort` and `filter`, and the
 * result type follows the projection ({@link ProjectedResult}).
 *
 * @typeParam T - The entity class.
 *
 * @example
 * ```ts
 * const repo = client.getRepository(Customer);
 *
 * const created = await repo.create({ givenName: 'Jane', countryCode: 'US' });
 * const customers = await repo.findMany({
 *   filter: { countryCode: 'US' },
 *   projection: ['id', 'givenName'],
 *   sort: ['givenName'],
 *   limit: 20,
 * });
 * await repo.update(created.id, { givenName: 'Janet' });
 * await repo.delete(created.id);
 * ```
 */
export class Repository<T> extends AsyncEventEmitter<RepositoryEvents> {
  private readonly _executor: SqbClient | SqbConnection;
  private readonly _entity: EntityMetadata;
  private readonly _schema?: string;

  /**
   * Use `SqbClient.getRepository()` or `SqbConnection.getRepository()`
   * instead of calling this.
   *
   * @param entityDef - The entity metadata.
   * @param executor - A `SqbClient` (each call takes its own connection from the pool) or a `SqbConnection` (every call runs on it, inside any open transaction).
   * @param schema - The schema to set on the connection before each call.
   */
  constructor(
    entityDef: EntityMetadata,
    executor: SqbClient | SqbConnection,
    schema?: string,
  ) {
    super();
    this._executor = executor;
    this._entity = entityDef;
    this._schema = schema;
  }

  /** The entity metadata this repository operates on. */
  get entity(): EntityMetadata {
    return this._entity;
  }

  /** The entity class this repository operates on. */
  get type(): Type<T> {
    return this._entity.ctor;
  }

  /**
   * Inserts a row, then reads it back by its primary key and returns it.
   * Use {@link Repository.createOnly} when you do not need the row back.
   *
   * @param input - The field values of the new row.
   * @param options - `projection` selects the fields returned.
   * @returns The created row, read back from the database.
   * @throws TypeError If `input` is not given.
   * @throws Error If the entity has no primary key (nothing is inserted; use {@link Repository.createOnly}), no field of `input` can be inserted, a required column has no value, or the new row cannot be read back (`Unable to insert new row`).
   *
   * @example
   * ```ts
   * const customer = await repo.create({ givenName: 'Jane', countryCode: 'US' });
   * ```
   */
  create<O extends Repository.CreateOptions<T>>(
    input: PartialDTO<T>,
    options?: O & CheckedOptions<T, O>,
  ): Promise<ProjectedResult<T, O>>;
  create(
    input: PartialDTO<T>,
    options?: Repository.CreateOptions<T>,
  ): Promise<any> {
    return this._execute(async connection => {
      // Without a primary key the new row cannot be read back: fail before
      // inserting it
      if (!EntityMetadata.getPrimaryIndexColumns(this._entity).length)
        throw new Error(
          `${this._entity.name} has no primary key, so create() cannot read the new row back. Use createOnly()`,
        );
      const keyValue = await this._create(input, {
        ...options,
        connection,
        returning: true,
      });
      const result =
        keyValue && (await this._find(keyValue, { ...options, connection }));
      if (!result) throw new Error('Unable to insert new row');
      return result;
    }, options);
  }

  /**
   * Inserts a row without reading it back, which is cheaper than
   * {@link Repository.create}.
   *
   * @param input - The field values of the new row.
   * @param options - Command options.
   * @returns The new row's primary key: a single value for a one-column key,
   * or an object of key fields for a composite key. `undefined` if the
   * entity has no primary key.
   * @throws TypeError If `input` is not given.
   * @throws Error If no field of `input` can be inserted, a required column has no value, or the database returns no key for an entity with a primary key (`Unable to insert new row`).
   *
   * @example
   * ```ts
   * const id = await repo.createOnly({ givenName: 'Jane', countryCode: 'US' });
   * ```
   */
  createOnly(
    input: PartialDTO<T>,
    options?: StrictOmit<Repository.CreateOptions<T>, keyof Projection<T>>,
  ): Promise<any> {
    return this._execute(async connection => {
      const primaryIndex = EntityMetadata.getPrimaryIndex(this.entity);
      const r = await this._create(input, {
        ...options,
        connection,
        // Without a primary key there is no key to return
        returning: !!primaryIndex?.columns.length,
      });
      if (!primaryIndex || primaryIndex.columns.length > 1) return r;
      return r[primaryIndex.columns[0]];
    }, options);
  }

  /**
   * Counts the rows that match `options.filter`. Without a filter it counts
   * the whole table.
   *
   * @param options - `filter` and `params` select the rows.
   * @returns The number of matching rows.
   *
   * @example
   * ```ts
   * const total = await repo.count({ filter: { active: true } });
   * ```
   */
  count<O extends Repository.CountOptions<T>>(
    options?: O & CheckedOptions<T, O>,
  ): Promise<number>;
  count(options?: Repository.CountOptions<T>): Promise<number> {
    return this._execute(
      async connection => this._count({ ...options, connection }),
      options,
    );
  }

  /**
   * Deletes the row with the given primary key. `options.filter`, if
   * given, must also match.
   *
   * @param keyValue - The primary key: a value, or an object of key fields for a composite key.
   * @param options - `filter` and `params` add conditions.
   * @returns `true` if a row was deleted.
   * @throws Error If `keyValue` does not give every primary-key field, or the entity has no primary key.
   *
   * @example
   * ```ts
   * await repo.delete(1);
   * ```
   */
  delete<O extends Repository.DeleteOptions<T>>(
    keyValue: any | Record<string, any>,
    options?: O & CheckedOptions<T, O>,
  ): Promise<boolean>;
  delete(
    keyValue: any | Record<string, any>,
    options?: Repository.DeleteOptions<T>,
  ): Promise<boolean> {
    return this._execute(
      async connection => this._delete(keyValue, { ...options, connection }),
      options,
    );
  }

  /**
   * Deletes every row that matches `options.filter`. Without a filter it
   * deletes every row of the table, with no error and no confirmation.
   *
   * @param options - `filter` and `params` select the rows.
   * @returns The number of deleted rows.
   *
   * @example
   * ```ts
   * const deleted = await repo.deleteMany({ filter: { countryCode: 'XX' } });
   * ```
   */
  deleteMany<O extends Repository.DeleteManyOptions<T>>(
    options?: O & CheckedOptions<T, O>,
  ): Promise<number>;
  deleteMany(options?: Repository.DeleteManyOptions<T>): Promise<number> {
    return this._execute(
      async connection => this._deleteMany({ ...options, connection }),
      options,
    );
  }

  /**
   * Checks whether a row with the given primary key exists.
   * `options.filter`, if given, must also match.
   *
   * @param keyValue - The primary key: a value, or an object of key fields for a composite key.
   * @param options - `filter` and `params` add conditions.
   * @returns `true` if the row exists.
   * @throws Error If `keyValue` does not give every primary-key field, or the entity has no primary key.
   */
  exists<O extends Repository.ExistsOptions<T>>(
    keyValue: any | Record<string, any>,
    options?: O & CheckedOptions<T, O>,
  ): Promise<boolean>;
  exists(
    keyValue: any | Record<string, any>,
    options?: Repository.ExistsOptions<T>,
  ): Promise<boolean> {
    return this._execute(
      async connection => this._exists(keyValue, { ...options, connection }),
      options,
    );
  }

  /**
   * Checks whether any row matches `options.filter`. Without a filter it
   * checks whether the table has any row.
   *
   * @param options - `filter` and `params` select the rows.
   * @returns `true` if a matching row exists.
   *
   * @example
   * ```ts
   * await repo.existsOne({ filter: { givenName: 'Jane' } });
   * ```
   */
  existsOne<O extends Repository.ExistsOptions<T>>(
    options?: O & CheckedOptions<T, O>,
  ): Promise<boolean>;
  existsOne(options?: Repository.ExistsOptions<T>): Promise<boolean> {
    return this._execute(
      async connection => this._existsOne({ ...options, connection }),
      options,
    );
  }

  /**
   * Finds the row with the given primary key. `options.filter`, if given,
   * must also match.
   *
   * @param keyValue - The primary key: a value, or an object of key fields for a composite key.
   * @param options - `projection` selects the fields; `filter` and `params` add conditions.
   * @returns The row, or `undefined` if none matches.
   * @throws Error If `keyValue` does not give every primary-key field, or the entity has no primary key.
   *
   * @example
   * ```ts
   * const customer = await repo.findById(1);
   * const summary = await repo.findById(1, { projection: ['id', 'givenName'] });
   * ```
   */
  findById<O extends Repository.FindOptions<T>>(
    keyValue: any | Record<string, any>,
    options?: O & CheckedOptions<T, O>,
  ): Promise<ProjectedResult<T, O> | undefined>;
  findById(
    keyValue: any | Record<string, any>,
    options?: Repository.FindOptions<T>,
  ): Promise<any> {
    return this._execute(
      async connection => this._find(keyValue, { ...options, connection }),
      options,
    );
  }

  /**
   * Finds the first row that matches `options.filter`, like
   * {@link Repository.findMany} with `limit: 1`.
   *
   * @param options - Filter, projection, sort and offset.
   * @returns The row, or `undefined` if none matches.
   *
   * @example
   * ```ts
   * const customer = await repo.findOne({
   *   filter: { givenName: 'Jane' },
   *   sort: ['-id'],
   * });
   * ```
   */
  findOne<O extends Repository.FindOneOptions<T>>(
    options?: O & CheckedOptions<T, O>,
  ): Promise<ProjectedResult<T, O> | undefined>;
  findOne(options?: Repository.FindOneOptions<T>): Promise<any> {
    return this._execute(
      async connection =>
        await this._findOne({
          ...options,
          connection,
        }),
      options,
    );
  }

  /**
   * Finds the rows that match `options.filter`. Without a filter it returns
   * every row of the table. Association fields included by the projection
   * (by default those that are not `exclusive`) are loaded with the rows.
   *
   * @param options - Filter, projection, sort, paging and eager-loading limits.
   * @returns The matching rows; an empty array if none match.
   * @throws Error If a to-many association returns more rows than `maxEagerFetch`, or a `sort` field is unknown or not a data column.
   *
   * @example
   * ```ts
   * const customers = await repo.findMany({
   *   filter: { active: true },
   *   projection: ['id', 'givenName', 'country'],
   *   sort: ['givenName'],
   *   limit: 20,
   *   offset: 40,
   * });
   * ```
   */
  findMany<O extends Repository.FindManyOptions<T>>(
    options?: O & CheckedOptions<T, O>,
  ): Promise<ProjectedResult<T, O>[]>;
  findMany(options?: Repository.FindManyOptions<T>): Promise<any[]> {
    return this._execute(
      async connection => this._findMany({ ...options, connection }),
      options,
    );
  }

  /**
   * Updates the row with the given primary key, then reads it back and
   * returns it. `options.filter`, if given, must also match. Key fields in
   * `input` are ignored, so this cannot change the primary key.
   *
   * @param keyValue - The primary key: a value, or an object of key fields for a composite key.
   * @param input - The fields to change.
   * @param options - `projection` selects the fields returned; `filter` and `params` add conditions.
   * @returns The updated row, or `undefined` if no row was updated.
   * @throws TypeError If `input` is not given.
   * @throws Error If `keyValue` does not give every primary-key field, or a `notNull` column is set to `null`.
   *
   * @example
   * ```ts
   * const updated = await repo.update(1, { givenName: 'Janet' });
   * ```
   */
  update<O extends Repository.UpdateOptions<T>>(
    keyValue: any | Record<string, any>,
    input: PatchDTO<T>,
    options?: O & CheckedOptions<T, O>,
  ): Promise<ProjectedResult<T, O> | undefined>;
  update(
    keyValue: any | Record<string, any>,
    input: PatchDTO<T>,
    options?: Repository.UpdateOptions<T>,
  ): Promise<any> {
    return this._execute(async connection => {
      const opts = { ...options, connection };
      const keyValues = await this._update(keyValue, input, opts);
      if (keyValues) return this._find(keyValues, opts);
    }, options);
  }

  /**
   * Updates the row with the given primary key without reading it back.
   * `options.filter`, if given, must also match. Key fields in `input` are
   * ignored.
   *
   * @param keyValue - The primary key: a value, or an object of key fields for a composite key.
   * @param input - The fields to change.
   * @param options - `filter` and `params` add conditions.
   * @returns `true` if a row was updated.
   * @throws TypeError If `input` is not given.
   * @throws Error If `keyValue` does not give every primary-key field, or a `notNull` column is set to `null`.
   */
  updateOnly<O extends Repository.UpdateOnlyOptions<T>>(
    keyValue: any | Record<string, any>,
    input: PatchDTO<T>,
    options?: O & CheckedOptions<T, O>,
  ): Promise<boolean>;
  updateOnly(
    keyValue: any | Record<string, any>,
    input: PatchDTO<T>,
    options?: Repository.UpdateOnlyOptions<T>,
  ): Promise<boolean> {
    return this._execute(
      async connection =>
        !!(await this._update(keyValue, input, { ...options, connection })),
      options,
    );
  }

  /**
   * Updates every row that matches `options.filter`. Without a filter it
   * updates every row of the table, with no error and no confirmation.
   *
   * @param input - The fields to change.
   * @param options - `filter` and `params` select the rows.
   * @returns The number of updated rows.
   * @throws TypeError If `input` is not given.
   *
   * @example
   * ```ts
   * const count = await repo.updateMany(
   *   { active: false },
   *   { filter: { countryCode: 'XX' } },
   * );
   * ```
   */
  updateMany<O extends Repository.UpdateManyOptions<T>>(
    input: PartialDTO<T>,
    options?: O & CheckedOptions<T, O>,
  ): Promise<number>;
  updateMany(
    input: PartialDTO<T>,
    options?: Repository.UpdateManyOptions<T>,
  ): Promise<number> {
    return this._execute(
      async connection => this._updateMany(input, { ...options, connection }),
      options,
    );
  }

  /**
   * Runs `fn` with a connection: `opts.connection` if given, else this
   * repository's own fixed connection (if constructed with one), else a
   * freshly acquired-and-auto-released connection from the client. Applies
   * `this._schema` to the connection before calling `fn`, and emits
   * `'acquire'` when a new connection was acquired.
   */
  protected async _execute(
    fn: TransactionFunction,
    opts?: Repository.CommandOptions,
  ): Promise<any> {
    let connection = opts?.connection;
    const { SqbConnection } = await import('../client/sqb-connection.js');
    if (!connection && this._executor instanceof SqbConnection)
      connection = this._executor;
    if (connection) {
      if (this._schema) await connection.setSchema(this._schema);
      return fn(connection);
    }
    return (this._executor as SqbClient).acquire(async conn => {
      if (this._schema) await conn.setSchema(this._schema);
      await this.emitAsyncSerial('acquire', conn);
      return fn(conn);
    });
  }

  /** Inserts a new row via `CreateCommand`, returning its primary key value(s) when `options.returning` is set. */
  protected async _create(
    values: PartialDTO<T>,
    options: Repository.CreateOptions<T> & {
      connection: SqbConnection;
      returning?: boolean;
    },
  ): Promise<any> {
    if (!values) throw new TypeError('You must provide values');
    const keyValues = await CreateCommand.execute({
      ...options,
      entity: this._entity,
      values,
    });
    if (options.returning && !keyValues)
      throw new Error('Unable to insert new row');
    return keyValues;
  }

  /** Checks whether a row matching `keyValue` (plus any `options.filter`) exists. */
  protected async _exists(
    keyValue: any | Record<string, any>,
    options: Repository.ExistsOptions<T> & {
      connection: SqbConnection;
    },
  ): Promise<boolean> {
    const filter: any[] = [extractKeyValues(this._entity, keyValue, true)];
    if (options && options.filter) {
      if (Array.isArray(options.filter)) filter.push(...options.filter);
      else filter.push(options.filter);
    }
    return this._existsOne({
      ...options,
      filter,
    });
  }

  /** Checks whether any row matching `options.filter` exists, via `FindCommand`. */
  protected async _existsOne(
    options: Repository.ExistsOptions<T> & {
      connection: SqbConnection;
    },
  ): Promise<boolean> {
    const filter: any[] = [];
    if (options && options.filter) {
      if (Array.isArray(options.filter)) filter.push(...options.filter);
      else filter.push(options.filter);
    }
    const resp = await FindCommand.execute({
      ...options,
      filter,
      entity: this._entity,
      limit: 1,
    });
    return resp.length > 0;
  }

  /** Counts rows matching `options.filter`, via `CountCommand`. */
  protected async _count(
    options: Repository.CountOptions<T> & { connection: SqbConnection },
  ): Promise<number> {
    return CountCommand.execute({
      ...options,
      entity: this._entity,
    });
  }

  /** Runs a find query via `FindCommand`, returning all matching (converted) rows. */
  protected async _findMany(
    options: Repository.FindManyOptions<T> & {
      connection: SqbConnection;
    },
  ): Promise<PartialDTO<T>[]> {
    return await FindCommand.execute({
      ...options,
      entity: this._entity,
    });
  }

  /** Runs {@link Repository._findMany} limited to one row, returning it (or `undefined`). */
  protected async _findOne(
    options: Repository.FindOneOptions<T> & {
      connection: SqbConnection;
    },
  ): Promise<PartialDTO<T> | undefined> {
    const rows = await this._findMany({
      ...options,
      limit: 1,
    });
    return rows && rows[0];
  }

  /** Finds the single row matching `keyValue` (plus any `options.filter`). */
  protected async _find(
    keyValue: any | Record<string, any>,
    options: Repository.FindOptions<T> & {
      connection: SqbConnection;
    },
  ): Promise<PartialDTO<T> | undefined> {
    const filter: any[] = [extractKeyValues(this._entity, keyValue, true)];
    if (options && options.filter) {
      if (Array.isArray(options.filter)) filter.push(...options.filter);
      else filter.push(options.filter);
    }
    return await this._findOne({ ...options, filter, offset: 0 });
  }

  /** Deletes the single row matching `keyValue` (plus any `options.filter`), via `DeleteCommand`. */
  protected async _delete(
    keyValue: any | Record<string, any>,
    options: Repository.DeleteOptions<T> & {
      connection: SqbConnection;
    },
  ): Promise<boolean> {
    const filter: any[] = [extractKeyValues(this._entity, keyValue, true)];
    if (options && options.filter) {
      if (Array.isArray(options.filter)) filter.push(...options.filter);
      else filter.push(options.filter);
    }
    return !!(await DeleteCommand.execute({
      ...options,
      filter,
      entity: this._entity,
    }));
  }

  /** Deletes every row matching `options.filter`, via `DeleteCommand`. */
  protected async _deleteMany(
    options: Repository.DeleteManyOptions<T> & {
      connection: SqbConnection;
    },
  ): Promise<number> {
    return DeleteCommand.execute({
      ...options,
      entity: this._entity,
      filter: options?.filter,
      params: options?.params,
    });
  }

  /** Updates the single row matching `keyValue` (plus any `options.filter`), via `UpdateCommand`; returns the row's key values if a row was actually updated. */
  protected async _update(
    keyValue: any | Record<string, any>,
    values: PatchDTO<T>,
    options: Repository.UpdateOptions<T> & {
      connection: SqbConnection;
    },
  ): Promise<Record<string, any> | undefined> {
    if (!values) throw new TypeError('You must provide values');
    const keyValues = extractKeyValues(this._entity, keyValue, true);
    const filter = [keyValues];
    if (options.filter) {
      if (Array.isArray(options.filter)) filter.push(...options.filter);
      else filter.push(options.filter);
    }
    const updateValues = { ...values };
    Object.keys(keyValues).forEach(k => delete updateValues[k]);
    const rowsAffected = await UpdateCommand.execute({
      ...options,
      entity: this._entity,
      values: updateValues,
      filter,
    });
    return rowsAffected ? keyValues : undefined;
  }

  /** Updates every row matching `options.filter`, via `UpdateCommand`. */
  protected async _updateMany(
    values: PartialDTO<T>,
    options: Repository.UpdateManyOptions<T> & {
      connection: SqbConnection;
    },
  ): Promise<number> {
    if (!values) throw new TypeError('You must provide values');
    return await UpdateCommand.execute({
      ...options,
      entity: this._entity,
      values,
    });
  }
}
