import type { TypeThunk } from '../orm.type.js';
import { resolveEntityMeta } from '../util/orm.helper.js';
import type { EntityMetadata } from './entity-metadata.js';
import type { FieldMetadata } from './field-metadata.js';

/** Options accepted by the `@Embedded(...)` decorator: `fieldNamePrefix`, `fieldNameSuffix`, `hidden` and `exclusive`. */
export type EmbeddedFieldOptions = Partial<
  Omit<EmbeddedFieldMetadata, 'entity' | 'name' | 'kind' | 'type'>
>;

/**
 * Metadata of an `@Embedded` field: a nested object whose `@Column`
 * properties are stored in columns of the parent's table.
 */
export interface EmbeddedFieldMetadata extends FieldMetadata {
  readonly kind: 'object';
  /** The nested class, or a function that returns it. */
  type: TypeThunk;
  /** Added before the column name of each nested column. */
  fieldNamePrefix?: string;
  /** Added after the column name of each nested column. */
  fieldNameSuffix?: string;
}

/** Helpers for {@link EmbeddedFieldMetadata}. */
export namespace EmbeddedFieldMetadata {
  /**
   * Resolves `meta.type` and returns its {@link EntityMetadata}.
   *
   * @throws Error If `meta.type` does not resolve to a class with entity metadata.
   */
  export async function resolveType(
    meta: EmbeddedFieldMetadata,
  ): Promise<EntityMetadata> {
    const typ = await resolveEntityMeta(meta.type);
    if (typ) return typ;
    throw new Error(`Can't resolve type of ${meta.entity.name}.${meta.name}`);
  }
}
