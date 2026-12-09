import { EntityMetadata } from '../model/entity-metadata.js';
import type { IndexMetadata } from '../model/index-metadata.js';

/**
 * Class decorator that records an index on one or more properties. It only
 * records metadata (in `EntityMetadata.indexes`); it creates no database
 * index.
 *
 * @param fields - The property name or names in the index.
 * @param options - Index options (`name`, `unique`).
 * @throws Error If `fields` is not a string or an array.
 *
 * @example
 * ```ts
 * @Entity('customers')
 * @Index(['countryCode', 'city'], { name: 'idx_customer_location' })
 * class Customer {}
 * ```
 */
export function Index(
  fields: string | string[],
  options?: Omit<IndexMetadata, 'columns'>,
): ClassDecorator;
/**
 * Property decorator that records an index on the decorated property. It
 * only records metadata; it creates no database index.
 *
 * @param options - Index options (`name`, `unique`).
 * @throws Error If applied to a symbol-keyed property.
 *
 * @example
 * ```ts
 * class Customer {
 *   @Index({ unique: true })
 *   @Column()
 *   declare email: string;
 * }
 * ```
 */
export function Index(
  options?: Omit<IndexMetadata, 'columns'>,
): PropertyDecorator;
export function Index(
  arg0: any,
  arg1?: any,
): ClassDecorator | PropertyDecorator {
  return function (
    target: Object | Function,
    propertyKey?: string | symbol,
  ): void {
    if (typeof target === 'function') {
      if (!(typeof arg0 === 'string' || Array.isArray(arg0)))
        throw new Error(`You must specify index column(s)`);
      const model = EntityMetadata.define(target);
      return EntityMetadata.addIndex(model, { ...arg1, columns: arg0 });
    }
    if (!target.constructor)
      throw new Error(
        'Property decorators can be used for class properties only',
      );
    if (typeof propertyKey !== 'string')
      throw new Error(
        'Index() decorator can be used for string property keys only',
      );
    const model = EntityMetadata.define(target.constructor);
    EntityMetadata.addIndex(model, { ...arg0, columns: [propertyKey] });
  };
}
