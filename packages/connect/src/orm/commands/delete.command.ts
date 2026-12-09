import { And, Delete, LogicalOperator, TableName } from '@sqb/builder';
import type { SqbConnection } from '../../client/sqb-connection.js';
import { EntityMetadata } from '../model/entity-metadata.js';
import type { Repository } from '../repository.class.js';
import { prepareFilter } from './command.helper.js';

export type DestroyCommandArgs = {
  entity: EntityMetadata;
  connection: SqbConnection;
} & Repository.DeleteManyOptions;

/** Static-only implementation of `Repository.delete()`/`deleteMany()`: builds and executes a `DELETE FROM ... WHERE ...` query. */
export class DeleteCommand {
  // istanbul ignore next
  protected constructor() {
    throw new Error('This class is abstract');
  }

  /** Builds and executes the delete query, returning the number of rows deleted. */
  static async execute(args: DestroyCommandArgs): Promise<number> {
    const { connection, entity, filter, params } = args;

    const where: LogicalOperator = And();
    if (filter) await prepareFilter(entity, filter, where);
    // An empty filter (or one that resolves to zero conditions) must be allowed
    const query = Delete(
      TableName({
        table: entity.tableName!,
        alias: 'T',
        optimizerHint: args.optimizerHint,
      }),
    );
    if (args.comment) {
      if (Array.isArray(args.comment))
        args.comment.forEach(c => query.comment(c));
      else query.comment(args.comment as any);
    }

    query.where(...where._items);
    // Execute query
    const resp = await connection.execute(query, {
      params,
      objectRows: false,
      cursor: false,
      prettyPrint: args.prettyPrint,
    });
    return (resp && resp.rowsAffected) || 0;
  }
}
