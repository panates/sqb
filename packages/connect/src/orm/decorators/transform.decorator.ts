import { EntityMetadata } from '../model/entity-metadata.js';
import type { ColumnTransformFunction } from '../orm.type.js';

/**
 * Property decorator that sets the column's `parse` function, which
 * converts a value read from the database before it is set on the result
 * object. If the property has no `@Column` yet, it becomes a column with
 * default options.
 *
 * @param fn - Receives the database value and the property name; returns the value to use.
 * @throws Error If applied to a symbol-keyed property.
 *
 * @example
 * ```ts
 * const GenderMap = { M: 'Male', F: 'Female' };
 *
 * @Column(DataType.CHAR)
 * @Parse(v => GenderMap[v] || 'Unknown')
 * declare gender: string;
 * ```
 */
export function Parse(fn: ColumnTransformFunction): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error('You can define a Column for only string properties');
    const entity = EntityMetadata.define(target.constructor);
    EntityMetadata.defineColumnField(entity, propertyKey).parse = fn;
  };
}

/**
 * Property decorator that sets the column's `serialize` function, which
 * converts a value before it is written to the database by `create` and
 * `update`. If the property has no `@Column` yet, it becomes a column with
 * default options.
 *
 * @param fn - Receives the value and the property name; returns the value to write.
 * @throws Error If applied to a symbol-keyed property.
 *
 * @example
 * ```ts
 * @Column(DataType.CHAR)
 * @Serialize(v => (v === 'Male' ? 'M' : 'F'))
 * declare gender: string;
 * ```
 */
export function Serialize(fn: ColumnTransformFunction): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error('You can define a Column for only string properties');
    const entity = EntityMetadata.define(target.constructor);
    EntityMetadata.defineColumnField(entity, propertyKey).serialize = fn;
  };
}
