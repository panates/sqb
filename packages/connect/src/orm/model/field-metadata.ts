import type { FieldKind } from '../orm.type.js';
import type { EntityMetadata } from './entity-metadata.js';

/**
 * Base shape shared by every entity field descriptor - {@link ColumnFieldMetadata}
 * (a plain data column), {@link EmbeddedFieldMetadata} (a nested sub-object),
 * and {@link AssociationFieldMetadata} (a relation to another entity),
 * distinguished by `kind`.
 */
export interface FieldMetadata {
  /** The entity this field belongs to. */
  readonly entity: EntityMetadata;
  /** The field's property name on the entity class. */
  readonly name: string;
  /** Discriminates which concrete field-metadata variant this is. */
  readonly kind: FieldKind;

  /**
   * Never returned by the find methods, even when named in `projection`.
   */
  hidden?: boolean;

  /**
   * Left out of find results unless named in the `projection` option.
   */
  exclusive?: boolean;
}
