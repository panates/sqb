import { DataType } from '@sqb/builder';
import type { ColumnFieldOptions } from '../model/column-field-metadata.js';
import { EntityMetadata } from '../model/entity-metadata.js';
import { DECORATOR_FACTORY } from '../orm.const.js';

/**
 * Property decorator that maps a property to a table column.
 *
 * `type` and `dataType` are filled in when not given:
 * - `type` comes from the property's TypeScript type (needs
 *   `emitDecoratorMetadata`). An array type gives `type: String` and
 *   `isArray: true`, unless `isArray` is given.
 * - If `type` is another entity class, `dataType` is `DataType.JSON`.
 * - Otherwise `dataType` follows `type`: `Boolean` to `BOOL`, `Number` to
 *   `NUMBER`, `Date` to `TIMESTAMP`, `Buffer` to `BINARY`, anything else
 *   to `VARCHAR`.
 * - If only `dataType` is given, `type` follows it the other way round
 *   (`String` when there is no match).
 *
 * Applying `@Column` again to the same property merges the options.
 *
 * @param type - The column's {@link DataType}. Shorthand for `{ dataType: type }`.
 * @throws Error If applied to a symbol-keyed property.
 *
 * @example
 * ```ts
 * import { Column, DataType, Entity } from '@sqb/connect';
 *
 * @Entity('customers')
 * class Customer {
 *   @Column()
 *   declare givenName: string;
 *
 *   @Column(DataType.CHAR)
 *   declare gender: string;
 *
 *   @Column({ fieldName: 'birth_date', dataType: DataType.DATE, exclusive: true })
 *   declare birthDate?: Date;
 * }
 * ```
 */
export function Column(type?: DataType): PropertyDecorator;
/**
 * Property decorator that maps a property to a table column, with full
 * options. See the other overload for how `type` and `dataType` are filled
 * in.
 *
 * @param options - The column options.
 * @throws Error If applied to a symbol-keyed property.
 */
export function Column(options?: ColumnFieldOptions): PropertyDecorator;
export function Column(arg0): PropertyDecorator {
  return Column[DECORATOR_FACTORY](arg0);
}

/** @internal */
Column[DECORATOR_FACTORY] = function (arg0: any): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error('Symbol properties are not accepted');
    // Copy, so the caller's options object is not changed
    const options = typeof arg0 === 'string' ? { dataType: arg0 } : { ...arg0 };
    const entity = EntityMetadata.define(target.constructor);

    if (!options.type) {
      const typ = Reflect.getMetadata(
        'design:type',
        entity.ctor.prototype,
        propertyKey,
      );
      if (typ === Array) {
        options.type = String;
        // An explicit `isArray` wins over the reflected type.
        if (options.isArray == null) options.isArray = true;
      } else options.type = typ;
    }

    if (
      !options.dataType &&
      typeof options.type === 'function' &&
      EntityMetadata.get(options.type)
    ) {
      options.dataType = DataType.JSON;
    }

    EntityMetadata.defineColumnField(entity, propertyKey, options);
  };
};
