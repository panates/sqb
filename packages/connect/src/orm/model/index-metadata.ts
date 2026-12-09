/**
 * An index of an entity, recorded by `@Index` or `@PrimaryKey`. Metadata
 * only: no database index is created.
 */
export interface IndexMetadata {
  /**
   * The property names in the index.
   */
  columns: string[];

  /**
   * The index name.
   */
  name?: string;

  /**
   * The index is unique.
   */
  unique?: boolean;

  /**
   * The index is the primary key. `@PrimaryKey` sets it; an entity has at most one.
   */
  primary?: boolean;
}
