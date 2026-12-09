/** The `Reflect` metadata key under which an entity class's {@link EntityMetadata} is stored. */
export const ENTITY_METADATA_KEY = Symbol.for('SQB_ENTITY_METADATA');
/**
 * Property key under which a `BaseEntity` instance keeps the repository
 * it was loaded through.
 *
 * @internal
 */
export const REPOSITORY_KEY = Symbol.for('SQB_REPOSITORY');
/**
 * Property key under which some decorators (for example `@Column`) keep
 * their implementation function.
 *
 * @internal
 */
export const DECORATOR_FACTORY = Symbol.for('decorator.factory');
