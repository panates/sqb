import { EntityMetadata } from '../model/entity-metadata.js';
import type { TypeThunk } from '../orm.type.js';

/**
 * Property decorator that declares the property as a foreign key to
 * another entity. It does not add a field. `@Link` uses it to find the
 * join columns between two entities.
 *
 * @param type - The referenced entity class, or a function that returns it.
 * @param targetKey - The referenced property of the target. Defaults to its primary key.
 * @throws Error If applied to a symbol-keyed property.
 *
 * @example
 * ```ts
 * @Entity('customers')
 * class Customer {
 *   @Column()
 *   @ForeignKey(Country)
 *   declare countryCode: string;
 * }
 * ```
 */
export function ForeignKey(
  type: TypeThunk,
  targetKey?: string,
): PropertyDecorator {
  return function (
    target: Object | Function,
    propertyKey?: string | symbol,
  ): void {
    if (typeof propertyKey !== 'string')
      throw new Error('Symbol properties are not accepted');
    const entity = EntityMetadata.define(target.constructor);
    EntityMetadata.addForeignKey(entity, propertyKey, type, targetKey);
  };
}
