import { camelCase } from 'putil-varhelpers';
import type { AssociationSettings, TypeThunk } from '../orm.type.js';
import { resolveEntityMeta } from '../util/orm.helper.js';
import type { ColumnFieldMetadata } from './column-field-metadata.js';
import type { EntityMetadata } from './entity-metadata.js';

/**
 * A relation from one entity (`source`) to another (`target`). It backs
 * `@ForeignKey` and each hop of a `@Link` chain (see {@link AssociationNode}).
 *
 * The key columns are resolved on first use by the `resolve*` methods.
 * A key you give is used. A key you leave out comes from a `@ForeignKey`
 * between the two entities (either direction). Failing that, a naming
 * convention is used: for a to-one
 * relation, the target's single primary-key column and a source column
 * named `<target>_<key>` (or its camelCase form); for a to-many relation,
 * the source's primary-key column and a target column named
 * `<source>_<key>` (or its camelCase form). The entity name starts in
 * lower case, and `id` is used when the entity has no single-column
 * primary key.
 */
export class Association {
  private _resolved?: boolean;
  private _source?: EntityMetadata; // cached value
  private _target?: EntityMetadata; // cached value
  private _sourceKey?: string | null; // cached value
  private _targetKey?: string | null; // cached value
  private _sourceProperty?: ColumnFieldMetadata;
  private _targetProperty?: ColumnFieldMetadata;
  /** A name for the relation, used in error messages. */
  name: string;
  /** The entity the relation starts from, or a function that returns it. */
  readonly source: TypeThunk;
  /** The entity the relation points to, or a function that returns it. */
  readonly target: TypeThunk;
  /** The source property that holds the key, as given. Resolved by `resolveSourceKey()` when omitted. */
  readonly sourceKey?: string;
  /** The target property that holds the key, as given. Resolved by `resolveTargetKey()` when omitted. */
  readonly targetKey?: string;
  /** Whether this association can resolve to more than one row (a to-many relation) rather than at most one (a to-one relation). */
  readonly many: boolean;

  /**
   * @param name - A name for the relation, used in error messages.
   * @param args - Source, target, keys and whether it is to-many.
   */
  constructor(name: string, args: AssociationSettings) {
    this.name = name;
    this.source = args.source;
    this.target = args.target;
    this.sourceKey = args.sourceKey;
    this.targetKey = args.targetKey;
    this.many = !!args.many;
  }

  /**
   * Resolves `source` and returns its entity metadata.
   *
   * @throws Error If `source` does not resolve to a class with entity metadata.
   */
  async resolveSource(): Promise<EntityMetadata> {
    this._source = await resolveEntityMeta(this.source);
    if (!this._source)
      throw new Error(
        `Can't resolve source entity of association "${this.name}"`,
      );
    return this._source;
  }

  /**
   * Resolves `target` and returns its entity metadata.
   *
   * @throws Error If `target` does not resolve to a class with entity metadata.
   */
  async resolveTarget(): Promise<EntityMetadata> {
    this._target = await resolveEntityMeta(this.target);
    if (!this._target)
      throw new Error(
        `Can't resolve target entity of association "${this.name}"`,
      );
    return this._target;
  }

  /**
   * Returns the source key property name, resolving it as described on the class.
   *
   * @throws Error If the key is not a column of the source entity.
   */
  async resolveSourceKey(): Promise<string> {
    await this._resolveKeys();
    // @ts-ignore
    return this._sourceKey;
  }

  /** Returns the column metadata of the source key, resolving it as described on the class. */
  async resolveSourceProperty(): Promise<ColumnFieldMetadata> {
    await this._resolveKeys();
    // @ts-ignore
    return this._sourceProperty;
  }

  /**
   * Returns the target key property name, resolving it as described on the class.
   *
   * @throws Error If the key is not a column of the target entity.
   */
  async resolveTargetKey(): Promise<string> {
    await this._resolveKeys();
    // @ts-ignore
    return this._targetKey;
  }

  /** Returns the column metadata of the target key, resolving it as described on the class. */
  async resolveTargetProperty(): Promise<ColumnFieldMetadata> {
    await this._resolveKeys();
    // @ts-ignore
    return this._targetProperty;
  }

  /** Whether this association can resolve to more than one row. */
  returnsMany(): boolean {
    return this.many;
  }

  /**
   * Resolves and caches `_sourceKey`/`_targetKey` (and their column
   * metadata): reuses an explicit `sourceKey`/`targetKey` if both were
   * given, otherwise looks for a matching foreign key between the source
   * and target entities (checked in both directions), and failing that,
   * falls back to `<entityName>_<primaryKeyColumn>`-style convention (in
   * camelCase if the plain snake_case form isn't a real column). A no-op if
   * already resolved.
   *
   * @throws Error If the resolved key doesn't name a real column on the corresponding entity.
   */
  protected async _resolveKeys(): Promise<void> {
    const { EntityMetadata } = await import('../model/entity-metadata.js');
    if (this._resolved) return;
    const source = await this.resolveSource();
    const target = await this.resolveTarget();
    let sourceKey = this.sourceKey || '';
    let targetKey = this.targetKey || '';

    if (!(sourceKey && targetKey)) {
      // Try to determine key fields from foreign key from source to target
      let foreign = await EntityMetadata.getForeignKeyFor(source, target);
      if (foreign && foreign !== this) {
        await foreign._resolveKeys();
        this._sourceKey = foreign._sourceKey;
        this._sourceProperty = foreign._sourceProperty;
        this._targetKey = foreign._targetKey;
        this._targetProperty = foreign._targetProperty;
        this._resolved = true;
        return;
      }
      // Try to determine key fields from foreign key from target to source
      foreign = await EntityMetadata.getForeignKeyFor(target, source);
      if (foreign && foreign !== this) {
        await foreign._resolveKeys();
        this._sourceKey = foreign._targetKey;
        this._sourceProperty = foreign._targetProperty;
        this._targetKey = foreign._sourceKey;
        this._targetProperty = foreign._sourceProperty;
        this._resolved = true;
        return;
      }

      if (this.many) {
        if (!sourceKey) {
          const primaryIndexColumns =
            EntityMetadata.getPrimaryIndexColumns(source);
          sourceKey =
            primaryIndexColumns && primaryIndexColumns.length === 1
              ? primaryIndexColumns[0].name
              : 'id';
        }
        if (!targetKey && sourceKey) {
          // snake-case
          let s =
            source.name[0].toLowerCase() +
            source.name.substring(1) +
            '_' +
            sourceKey;
          if (!EntityMetadata.getColumnField(target, s)) s = camelCase(s);
          targetKey = s;
        }
      } else {
        if (!targetKey) {
          const primaryIndexColumns =
            EntityMetadata.getPrimaryIndexColumns(target);
          targetKey =
            primaryIndexColumns && primaryIndexColumns.length === 1
              ? primaryIndexColumns[0].name
              : 'id';
        }

        if (!sourceKey && targetKey) {
          // snake-case
          let s =
            target.name[0].toLowerCase() +
            target.name.substring(1) +
            '_' +
            targetKey;
          if (!EntityMetadata.getColumnField(source, s)) s = camelCase(s);
          sourceKey = s;
        }
      }
    }
    this._targetProperty = EntityMetadata.getColumnField(target, targetKey);
    if (!this._targetProperty)
      throw new Error(`Can't determine target key of ${this.name}`);
    this._sourceProperty = EntityMetadata.getColumnField(source, sourceKey);
    if (!this._sourceProperty)
      throw new Error(`Can't determine source key of ${this.name}`);
    this._targetKey = targetKey;
    this._sourceKey = sourceKey;
    this._resolved = true;
  }
}
