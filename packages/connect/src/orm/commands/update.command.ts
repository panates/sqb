import { And, isSqlElement, Param, TableName, Update } from '@sqb/builder';
import type { SqbConnection } from '../../client/sqb-connection.js';
import { EntityMetadata } from '../model/entity-metadata.js';
import type { Repository } from '../repository.class.js';
import {
  checkEnumValue,
  isColumnField,
  isEmbeddedField,
  resolveEntityForEmbeddedField,
} from '../util/orm.helper.js';
import { prepareFilter } from './command.helper.js';

export type UpdateCommandArgs = {
  entity: EntityMetadata;
  connection: SqbConnection;
  values: any;
} & Repository.UpdateManyOptions;

type UpdateCommandContext = {
  entity: EntityMetadata;
  queryParams: any;
  queryValues: any;
  queryFilter: any[];
  colCount: number;
};

/** Static-only implementation of `Repository.update()`/`updateOnly()`/`updateMany()`: builds and executes an `UPDATE ... SET ... WHERE ...` query. */
export class UpdateCommand {
  // istanbul ignore next
  protected constructor() {
    throw new Error('This class is abstract');
  }

  /**
   * Builds and executes the update query.
   *
   * @returns The number of rows updated (`0` without even executing a query, if no field had a value to update).
   * @throws Error If the entity isn't `@Entity`-decorated.
   */
  static async execute(args: UpdateCommandArgs): Promise<number> {
    const { entity } = args;
    const tableName = entity.tableName;
    if (!tableName)
      throw new Error(
        `${entity.ctor.name} is not decorated with @Entity decorator`,
      );

    // Create a context
    const ctx: UpdateCommandContext = {
      entity,
      queryParams: {},
      queryValues: {},
      queryFilter: [],
      colCount: 0,
    };

    // Prepare
    await this._prepareParams(ctx, entity, args.values);
    if (!ctx.colCount) return 0;

    if (args.filter) await this._prepareFilter(ctx, args.filter);
    // An empty filter (or one that resolves to zero conditions) must be allowed
    const query = Update(
      TableName({
        table: tableName,
        alias: 'T',
        optimizerHint: args.optimizerHint,
      }),
      ctx.queryValues,
    ).where(...ctx.queryFilter);
    if (args.comment) {
      if (Array.isArray(args.comment))
        args.comment.forEach(c => query.comment(c));
      else query.comment(args.comment as any);
    }
    const qr = await args.connection.execute(query, {
      // The values to set are bound as named "I$_..." params, next to the
      // filter's params
      params: { ...args.params, ...ctx.queryParams },
      objectRows: false,
      cursor: false,
      prettyPrint: args.prettyPrint,
    });
    return qr.rowsAffected || 0;
  }

  /** Translates `filter` into `@sqb/builder` conditions appended onto `ctx.queryFilter`. */
  protected static async _prepareFilter(
    ctx: UpdateCommandContext,
    filter: any,
  ) {
    if (filter) {
      const where = And();
      await prepareFilter(ctx.entity, filter, where);
      ctx.queryFilter.push(...where._items);
    }
  }

  /**
   * Walks `entity`'s fields, converting each column value present in
   * `values` into a bound {@link Param} (applying `serialize` and enum
   * validation along the way, and passing a raw `@sqb/builder` SQL element
   * value straight through) and recursing into embedded fields with their
   * name prefix/suffix applied. Fields absent from `values` (`undefined`)
   * are left unset - only fields actually present are updated.
   *
   * @throws Error If a `notNull` column is explicitly set to `null`.
   */
  protected static async _prepareParams(
    ctx: UpdateCommandContext,
    entity: EntityMetadata,
    values: any,
    prefix?: string,
    suffix?: string,
  ) {
    let v;
    prefix = prefix || '';
    suffix = suffix || '';
    for (const col of Object.values(entity.fields)) {
      v = values[col.name];
      if (v === undefined) continue;
      if (isColumnField(col)) {
        if (col.noUpdate) continue;
        const fieldName = prefix + col.fieldName + suffix;
        if (isSqlElement(v)) {
          ctx.queryValues[fieldName] = v;
          continue;
        }
        if (typeof col.serialize === 'function') v = col.serialize(v, col.name);
        if (v === null && col.notNull)
          throw new Error(
            `${entity.name}.${col.name} is required and can't be null`,
          );
        if (v === undefined) continue;
        checkEnumValue(col, v);
        const k = ('I$_' + fieldName).substring(0, 30);
        ctx.queryValues[fieldName] = Param({
          name: k,
          dataType: col.dataType,
          isArray: col.isArray,
        });
        ctx.queryParams[k] = v;
        ctx.colCount++;
      } else if (v != null && isEmbeddedField(col)) {
        const type = await resolveEntityForEmbeddedField(col);
        await this._prepareParams(
          ctx,
          type,
          v,
          col.fieldNamePrefix,
          col.fieldNameSuffix,
        );
      }
    }
  }
}
