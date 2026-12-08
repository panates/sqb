import type { EmbeddedFieldOptions } from '../model/embedded-field-metadata.js';
import { EntityMetadata } from '../model/entity-metadata.js';
import type { TypeThunk } from '../orm.type.js';

/**
 * Property decorator that maps a nested object onto columns of the same
 * table. The nested class needs `@Column` properties; it does not need
 * `@Entity`. Use {@link EmbeddedFieldMetadata.fieldNamePrefix} and
 * `fieldNameSuffix` to keep its column names apart from the parent's.
 * For rows of another table, use `@Link` instead.
 *
 * @param type - The nested class, or a function that returns it (to avoid circular imports). Taken from the property's TypeScript type if omitted.
 * @param options - `fieldNamePrefix`, `fieldNameSuffix`, `hidden`, `exclusive`.
 * @throws Error If applied to a symbol-keyed property, or `type` is not given and cannot be read from the property type.
 *
 * @example
 * ```ts
 * class Address {
 *   @Column()
 *   declare city?: string;
 *
 *   @Column()
 *   declare street?: string;
 * }
 *
 * @Entity('customers')
 * class Customer {
 *   @Embedded(Address, { fieldNamePrefix: 'address_' })
 *   declare address: Address;
 * }
 * ```
 */
export function Embedded(
  type?: TypeThunk,
  options?: EmbeddedFieldOptions,
): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error('Symbol properties are not accepted');

    type = type || Reflect.getMetadata('design:type', target, propertyKey);
    if (typeof type !== 'function') throw new Error('"type" must be defined');

    const entity = EntityMetadata.define(target.constructor);
    EntityMetadata.defineEmbeddedField(entity, propertyKey, type, options);
  };
}
