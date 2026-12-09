import { DataType } from '@sqb/builder';
import type { Maybe, Type } from 'ts-gems';
import { ENTITY_METADATA_KEY } from '../orm.const.js';
import type { Ctor, TypeThunk } from '../orm.type.js';
import {
  isAssociationField,
  isColumnField,
  isEmbeddedField,
} from '../util/orm.helper.js';
import { Association } from './association.js';
import type {
  AssociationFieldMetadata,
  AssociationFieldOptions,
} from './association-field-metadata.js';
import { AssociationNode } from './association-node.js';
import type {
  ColumnFieldMetadata,
  ColumnFieldOptions,
} from './column-field-metadata.js';
import type {
  EmbeddedFieldMetadata,
  EmbeddedFieldOptions,
} from './embedded-field-metadata.js';
import type { IndexMetadata } from './index-metadata.js';

/** Any of the three field-metadata kinds an entity's fields can be. */
export type AnyFieldMetadata =
  ColumnFieldMetadata | EmbeddedFieldMetadata | AssociationFieldMetadata;
/**
 * Options accepted by the `@Entity(...)` decorator: `tableName`, `schema`
 * and `comment`.
 */
export type EntityOptions = Partial<
  Pick<EntityMetadata, 'schema' | 'comment' | 'tableName'>
> & {
  /**
   * Ignored: the entity name is always the class name.
   *
   * @deprecated Remove it; set `tableName` for the table. Will be removed in 7.0.0.
   */
  name?: string;
};

/**
 * The metadata `@sqb/connect` keeps for an entity class: its table, fields
 * (columns, embedded objects, associations), indexes, foreign keys and
 * lifecycle listeners. The ORM decorators build it. Read it with
 * `Entity.getMetadata(ctor)` or `EntityMetadata.get(ctor)`.
 */
export interface EntityMetadata {
  /** The decorated entity class. */
  readonly ctor: Type;
  /** The entity's name: the class name. */
  readonly name: string;
  /** The table name. `@Entity` sets it to the class name when none is given. */
  tableName?: string;
  /** The schema of the table, if any. */
  schema?: string;
  /** A description of the table, from `@Entity({ comment })`. */
  comment?: string;
  /** The entity's fields (including inherited ones), keyed by the lower-cased property name. */
  fields: Record<string, AnyFieldMetadata>;
  /** Indexes declared on this entity, including its primary key (marked with `primary: true`). */
  indexes: IndexMetadata[];
  /** Foreign-key associations declared via `@ForeignKey`. */
  foreignKeys: Association[];
  /** Lifecycle callbacks registered via `@BeforeInsert`/`@AfterInsert`/etc., keyed by event name. */
  eventListeners: Record<string, Function[]>;
}

/**
 * Functions that read {@link EntityMetadata}. Most code can use the
 * `Entity.*` helpers instead. The functions that build metadata are used by
 * the decorators and are internal.
 */
export namespace EntityMetadata {
  /**
   * Gets or creates the metadata for `ctor`, copying the base class's
   * metadata the first time.
   *
   * @internal
   */
  export function define(ctor: Ctor): EntityMetadata {
    const own = getOwn(ctor);
    if (own) return own;
    const baseMeta = get(ctor);
    const meta: EntityMetadata = {
      ctor: ctor as Type,
      name: ctor.name,
      fields: {},
      indexes: [],
      foreignKeys: [],
      eventListeners: {},
    };
    Reflect.defineMetadata(ENTITY_METADATA_KEY, meta, ctor);
    // Merge base entity columns into this one
    if (baseMeta) {
      EntityMetadata.mixin(meta, baseMeta);
    }

    return meta;
  }

  /**
   * Returns the metadata of `ctor`, or of its nearest base class that has
   * one, or `undefined`.
   */
  export function get(ctor: Ctor): Maybe<EntityMetadata> {
    return Reflect.getMetadata(ENTITY_METADATA_KEY, ctor);
  }

  /** Returns the metadata defined on `ctor` itself, ignoring base classes, or `undefined`. */
  export function getOwn(ctor: Ctor): Maybe<EntityMetadata> {
    return Reflect.getOwnMetadata(ENTITY_METADATA_KEY, ctor);
  }

  /** Returns a field of any kind by its property name (case-insensitive), or `undefined`. */
  export function getField(
    entity: EntityMetadata,
    fieldName: string,
  ): Maybe<AnyFieldMetadata> {
    return fieldName ? entity.fields[fieldName.toLowerCase()] : undefined;
  }

  /**
   * Returns a column field by its property name (case-insensitive), or
   * `undefined` if there is no such field.
   *
   * @throws Error If the field exists but is not a column.
   */
  export function getColumnField(
    entity: EntityMetadata,
    fieldName: string,
  ): Maybe<ColumnFieldMetadata> {
    const el = getField(entity, fieldName);
    if (el && !isColumnField(el))
      throw new Error(
        `"${el.name}" requested as "column" but it is "${el.kind}"`,
      );
    return el as ColumnFieldMetadata;
  }

  /**
   * Returns an embedded field by its property name (case-insensitive), or
   * `undefined` if there is no such field.
   *
   * @throws Error If the field exists but is not an embedded field.
   */
  export function getEmbeddedField(
    entity: EntityMetadata,
    fieldName: string,
  ): Maybe<EmbeddedFieldMetadata> {
    const el = getField(entity, fieldName);
    if (el && !isEmbeddedField(el))
      throw new Error(
        `"${el.name}" requested as "embedded" but it is "${el.kind}"`,
      );
    return el as EmbeddedFieldMetadata;
  }

  /**
   * Returns an association field by its property name (case-insensitive),
   * or `undefined` if there is no such field.
   *
   * @throws Error If the field exists but is not an association.
   */
  export function getAssociationField(
    entity: EntityMetadata,
    fieldName: string,
  ): Maybe<AssociationFieldMetadata> {
    const el = getField(entity, fieldName);
    if (el && !isAssociationField(el)) {
      throw new Error(
        `"${el.name}" requested as "association" but it is "${el.kind}"`,
      );
    }
    return el as AssociationFieldMetadata;
  }

  /** Returns the first field for which `predicate` returns true, or `undefined`. */
  export function findField(
    entity: EntityMetadata,
    predicate: (el: AnyFieldMetadata) => boolean,
  ): Maybe<AnyFieldMetadata> {
    return Object.values(entity.fields).find(predicate);
  }

  /** Returns the column field mapped to a table column name (case-insensitive), or `undefined`. */
  export function getColumnFieldByFieldName(
    entity: EntityMetadata,
    fieldName: string,
  ): Maybe<ColumnFieldMetadata> {
    if (!fieldName) return;
    fieldName = fieldName.toLowerCase();
    for (const prop of Object.values(entity.fields)) {
      if (isColumnField(prop) && prop.fieldName.toLowerCase() === fieldName)
        return prop;
    }
  }

  // Without a filter, the result is cached on the entity (invalidated
  // whenever a field is added).
  /**
   * Returns the property names of the entity's fields, optionally only
   * those for which `filter` returns true.
   */
  export function getFieldNames(
    entity: EntityMetadata,
    filter?: (el: AnyFieldMetadata) => boolean,
  ): string[] {
    if (filter) {
      const out: string[] = [];
      for (const el of Object.values(entity.fields)) {
        if (el && (!filter || filter(el))) out.push(el.name);
      }
      return out;
    }
    // Create a cached name array
    if (!Object.prototype.hasOwnProperty.call(entity, '_fieldNames')) {
      Object.defineProperty(entity, '_fieldNames', {
        enumerable: false,
        configurable: true,
        writable: true,
        value: Object.values(entity.fields).map(m => m.name),
      });
    }
    return (entity as any)._fieldNames as string[];
  }

  /** Returns the property names of the column fields. */
  export function getColumnFieldNames(entity: EntityMetadata): string[] {
    return getFieldNames(entity, isColumnField);
  }

  /** Returns the property names of the embedded fields. */
  export function getEmbeddedFieldNames(entity: EntityMetadata): string[] {
    return getFieldNames(entity, isEmbeddedField);
  }

  /** Returns the property names of the association fields. */
  export function getAssociationFieldNames(entity: EntityMetadata): string[] {
    return getFieldNames(entity, isAssociationField);
  }

  /** Returns the property names of the fields that are not associations. */
  export function getNonAssociationFieldNames(
    entity: EntityMetadata,
  ): string[] {
    return getFieldNames(entity, x => !isAssociationField(x));
  }

  /** Returns the property names of the column fields used in an INSERT (not `noInsert`). */
  export function getInsertColumnNames(entity: EntityMetadata): string[] {
    return getFieldNames(entity, x => isColumnField(x) && !x.noInsert);
  }

  /** Returns the property names of the column fields used in an UPDATE (not `noUpdate`). */
  export function getUpdateColumnNames(entity: EntityMetadata): string[] {
    return getFieldNames(entity, x => isColumnField(x) && !x.noUpdate);
  }

  /** Returns the entity's primary-key index, or `undefined` if none is declared. */
  export function getPrimaryIndex(
    entity: EntityMetadata,
  ): Maybe<IndexMetadata> {
    return entity.indexes && entity.indexes.find(idx => idx.primary);
  }

  /**
   * Returns the column fields of the primary key, in key order. Returns an
   * empty array when the entity has no primary key.
   *
   * @throws Error If a primary-key column is not a column field of the entity.
   */
  export function getPrimaryIndexColumns(
    entity: EntityMetadata,
  ): ColumnFieldMetadata[] {
    const idx = getPrimaryIndex(entity);
    const out: ColumnFieldMetadata[] = [];
    if (idx) {
      for (const k of idx.columns) {
        const col = getColumnField(entity, k);
        if (!col)
          throw new Error(
            `Data column "${k}" in primary index of ${entity.name} does not exists`,
          );
        out.push(col);
      }
    }
    return out;
  }

  /** Returns the foreign key declared on `src` that points at `trg`, or `undefined`. */
  export async function getForeignKeyFor(
    src: EntityMetadata,
    trg: EntityMetadata,
  ): Promise<Maybe<Association>> {
    if (!src.foreignKeys) return;
    for (const f of src.foreignKeys) {
      if ((await f.resolveTarget()) === trg) return f;
    }
  }

  /**
   * Adds an index to the entity. A primary index clears `primary` from
   * the existing indexes.
   *
   * @internal
   */
  export function addIndex(entity: EntityMetadata, index: IndexMetadata): void {
    entity.indexes = entity.indexes || [];
    index = {
      ...index,
      columns: Array.isArray(index.columns) ? index.columns : [index.columns],
    };
    if (index.primary) entity.indexes.forEach(idx => delete idx.primary);
    entity.indexes.push(index);
  }

  /**
   * Adds a foreign key from `propertyKey` to `target`. Used by `@ForeignKey`.
   *
   * @internal
   */
  export function addForeignKey(
    entity: EntityMetadata,
    propertyKey: string,
    target: TypeThunk,
    targetKey?: string,
  ): void {
    entity.foreignKeys = entity.foreignKeys || [];
    const fk = new Association(entity.name + '.' + propertyKey, {
      source: entity.ctor,
      sourceKey: propertyKey,
      target,
      targetKey,
    });
    entity.foreignKeys.push(fk);
  }

  /**
   * Adds a lifecycle listener (for example `'before-insert'`). Used by the
   * event decorators.
   *
   * @throws Error If `fn` is not a function.
   * @internal
   */
  export function addEventListener(
    entity: EntityMetadata,
    event: string,
    fn: Function,
  ): void {
    if (typeof fn !== 'function')
      throw new Error('Property must be a function');
    entity.eventListeners = entity.eventListeners || {};
    entity.eventListeners[event] = entity.eventListeners[event] || [];
    entity.eventListeners[event].push(fn);
  }

  // Infers `type` from `dataType` and `dataType` from `type` when one of
  // them is missing.
  /**
   * Defines a column field, or merges options into an existing one.
   * Used by `@Column`.
   *
   * @internal
   */
  export function defineColumnField(
    entity: EntityMetadata,
    name: string,
    options: ColumnFieldOptions = {},
  ): ColumnFieldMetadata {
    delete (entity as any)._fieldNames;
    let prop = EntityMetadata.getField(entity, name);
    if (isColumnField(prop)) options = { ...prop, ...options };

    if (!options.type) {
      switch (options.dataType) {
        case DataType.BOOL:
          options.type = Boolean;
          break;
        case DataType.VARCHAR:
        case DataType.CHAR:
        case DataType.TEXT:
          options.type = String;
          break;
        case DataType.NUMBER:
        case DataType.DOUBLE:
        case DataType.FLOAT:
        case DataType.INTEGER:
        case DataType.SMALLINT:
          options.type = Number;
          break;
        case DataType.TIMESTAMP:
        case DataType.TIMESTAMPTZ:
          options.type = Date;
          break;
        case DataType.BINARY:
          options.type = Buffer;
          break;
        default:
          options.type = String;
      }
    }
    if (!options.dataType) {
      switch (options.type) {
        case Boolean:
          options.dataType = DataType.BOOL;
          break;
        case Number:
          options.dataType = DataType.NUMBER;
          break;
        case Date:
          options.dataType = DataType.TIMESTAMP;
          break;
        case Array:
          options.dataType = DataType.VARCHAR;
          if (options.isArray == null) options.isArray = true;
          break;
        case Buffer:
          options.dataType = DataType.BINARY;
          break;
        default:
          options.dataType = DataType.VARCHAR;
      }
    }

    prop = {
      fieldName: name,
      ...options,
      kind: 'column',
      entity,
      name,
    } satisfies ColumnFieldMetadata;
    entity.fields[name.toLowerCase()] = prop;
    return prop;
  }

  /**
   * Defines an embedded field, or merges options into an existing one.
   * Used by `@Embedded`.
   *
   * @internal
   */
  export function defineEmbeddedField(
    entity: EntityMetadata,
    name: string,
    type: TypeThunk,
    options?: EmbeddedFieldOptions,
  ): EmbeddedFieldMetadata {
    delete (entity as any)._fieldNames;
    let prop = EntityMetadata.getField(entity, name);
    if (isEmbeddedField(prop)) options = { ...prop, ...options };
    prop = {
      ...options,
      kind: 'object',
      entity,
      name,
      type,
    } satisfies EmbeddedFieldMetadata;
    entity.fields[name.toLowerCase()] = prop;
    return prop;
  }

  // Assigns each hop in the association chain a unique name
  // (`<entity>.<propertyKey>#<hop>`).
  /**
   * Defines an association field. Used by `@Link`.
   *
   * @internal
   */
  export function defineAssociationField(
    entity: EntityMetadata,
    propertyKey: string,
    association: AssociationNode,
    options?: AssociationFieldOptions,
  ): AssociationFieldMetadata {
    delete (entity as any)._fieldNames;
    const prop = {
      ...options,
      kind: 'association',
      entity,
      name: propertyKey,
      association,
    } satisfies AssociationFieldMetadata;
    let l: AssociationNode | undefined = association;
    let i = 1;
    while (l) {
      l.name = entity.name + '.' + propertyKey + '#' + i++;
      l = l.next;
    }
    entity.fields[propertyKey.toLowerCase()] = prop;
    return prop;
  }

  /**
   * Sets the entity's primary key. Used by `@PrimaryKey`.
   *
   * @internal
   */
  export function setPrimaryKeys(
    entity: EntityMetadata,
    column: string | string[],
    options?: Omit<IndexMetadata, 'columns' | 'unique' | 'primary'>,
  ): void {
    addIndex(entity, {
      ...options,
      columns: Array.isArray(column) ? column : [column],
      unique: true,
      primary: true,
    });
  }

  /**
   * Copies `base`'s table mapping (if `derived` has none), indexes,
   * foreign keys, listeners and fields onto `derived`.
   *
   * @param filter - When given, only the fields (and the indexes and foreign keys on them) it accepts are copied.
   * @internal
   */
  export function mixin(
    derived: EntityMetadata,
    base: EntityMetadata,
    filter?: (n: string) => boolean,
  ) {
    const hasField = (k: string) => !filter || filter(k);

    delete (derived as any)._fieldNames;
    if (!derived.tableName) {
      derived.tableName = base.tableName;
      derived.schema = base.schema;
      derived.comment = base.comment;
    }
    // Copy indexes
    if (base.indexes && base.indexes.length) {
      const hasPrimaryIndex = !!getPrimaryIndex(derived);
      for (const idx of base.indexes) {
        if (!idx.columns.find(x => !hasField(x))) {
          if (hasPrimaryIndex)
            addIndex(derived, { ...idx, primary: undefined });
          else addIndex(derived, idx);
        }
      }
    }

    // Copy foreign indexes
    if (base.foreignKeys && base.foreignKeys.length) {
      derived.foreignKeys = derived.foreignKeys || [];
      for (const fk of base.foreignKeys) {
        if (!fk.sourceKey || hasField(fk.sourceKey)) {
          const newFk = new Association(fk.name, {
            ...fk,
            source: derived.ctor,
          });
          derived.foreignKeys.push(newFk);
        }
      }
    }

    // Copy event listeners
    if (base.eventListeners) {
      for (const [event, arr] of Object.entries(base.eventListeners)) {
        arr.forEach(fn => EntityMetadata.addEventListener(derived, event, fn));
      }
    }

    // Copy fields
    derived.fields = derived.fields || {};
    for (const [n, p] of Object.entries(base.fields)) {
      if (!hasField(n)) continue;
      const o: any = Object.assign({}, p);
      o.entity = derived;
      Object.setPrototypeOf(o, Object.getPrototypeOf(p));
      derived.fields[n] = o;
    }
  }
}
