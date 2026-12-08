import type { Maybe, Type } from 'ts-gems';
import type { AssociationFieldMetadata } from '../model/association-field-metadata.js';
import type { ColumnFieldMetadata } from '../model/column-field-metadata.js';
import { EmbeddedFieldMetadata } from '../model/embedded-field-metadata.js';
import {
  type AnyFieldMetadata,
  EntityMetadata,
  type EntityOptions,
} from '../model/entity-metadata.js';
import type { IndexMetadata } from '../model/index-metadata.js';
import { applyMixins } from '../util/apply-mixins.js';

/**
 * Class decorator that marks a class as an entity mapped to a table.
 *
 * - `@Entity('table_name')` sets only the table name.
 * - `@Entity({ tableName, schema, comment })` sets all options.
 * - `@Entity()` uses the class name as the table name, as it is.
 *
 * A subclass of an entity gets the base class's fields, keys and
 * listeners.
 *
 * @param options - A table name, or an options object.
 *
 * @example
 * ```ts
 * import { BaseEntity, Column, Entity, PrimaryKey } from '@sqb/connect';
 *
 * @Entity('countries')
 * export class Country extends BaseEntity {
 *   @PrimaryKey()
 *   @Column()
 *   declare code: string;
 *
 *   @Column()
 *   declare name: string;
 * }
 * ```
 */
export function Entity(options?: EntityOptions | string): ClassDecorator {
  return function (target) {
    const opts: EntityOptions = typeof options === 'object' ? options : {};
    const tableName = typeof options === 'string' ? options : opts.tableName;
    const entity = EntityMetadata.define(target);
    entity.tableName = tableName || target.name;
    if (opts.schema) entity.schema = opts.schema;
    if (opts.comment) entity.comment = opts.comment;
  };
}

/**
 * Helpers that read an entity class's {@link EntityMetadata}, and helpers
 * that build new entity classes from existing ones (`mixin`, `Pick`,
 * `Omit`, `Union`).
 *
 * The read helpers take the class itself. They return `undefined` or an
 * empty array when the class has no entity metadata.
 */
export namespace Entity {
  /**
   * Returns the entity metadata of a class, or of its nearest base class
   * that has one, or `undefined`.
   *
   * @see {@link EntityMetadata.get}
   */
  export const getMetadata = EntityMetadata.get;
  /**
   * Returns the entity metadata defined on the class itself, ignoring base
   * classes, or `undefined`.
   *
   * @see {@link EntityMetadata.getOwn}
   */
  export const getOwnMetadata = EntityMetadata.getOwn;

  /**
   * Returns a field of any kind (column, embedded, association) by its
   * property name (case-insensitive), or `undefined`.
   *
   * @see {@link EntityMetadata.getField}
   */
  export function getField<T>(
    ctor: Type<T>,
    key: keyof T | string,
  ): Maybe<AnyFieldMetadata> {
    const model = EntityMetadata.get(ctor);
    return model && EntityMetadata.getField(model, key as string);
  }

  /**
   * Returns a column field by its property name, or `undefined`.
   *
   * @throws Error If the field exists but is not a column.
   * @see {@link EntityMetadata.getColumnField}
   */
  export function getColumnField<T>(
    ctor: Type<T>,
    key: keyof T | string,
  ): Maybe<ColumnFieldMetadata> {
    const model = EntityMetadata.get(ctor);
    return model && EntityMetadata.getColumnField(model, key as string);
  }

  /**
   * Returns an embedded field by its property name, or `undefined`.
   *
   * @throws Error If the field exists but is not an embedded field.
   * @see {@link EntityMetadata.getEmbeddedField}
   */
  export function getEmbeddedField<T>(
    ctor: Type<T>,
    key: keyof T | string,
  ): Maybe<EmbeddedFieldMetadata> {
    const model = EntityMetadata.get(ctor);
    return model && EntityMetadata.getEmbeddedField(model, key as string);
  }

  /**
   * Returns an association (`@Link`) field by its property name, or `undefined`.
   *
   * @throws Error If the field exists but is not an association.
   * @see {@link EntityMetadata.getAssociationField}
   */
  export function getAssociationField<T>(
    ctor: Type<T>,
    key: keyof T | string,
  ): Maybe<AssociationFieldMetadata> {
    const model = EntityMetadata.get(ctor);
    return model && EntityMetadata.getAssociationField(model, key as string);
  }

  /**
   * Returns the column field mapped to a database column name
   * (case-insensitive), or `undefined`.
   *
   * @see {@link EntityMetadata.getColumnFieldByFieldName}
   */
  export function getColumnFieldByFieldName(
    ctor: Type,
    fieldName: string,
  ): Maybe<ColumnFieldMetadata> {
    const model = EntityMetadata.get(ctor);
    return model && EntityMetadata.getColumnFieldByFieldName(model, fieldName);
  }

  /**
   * Returns the first field for which `predicate` returns true, or `undefined`.
   *
   * @see {@link EntityMetadata.findField}
   */
  export function find(
    ctor: Type,
    predicate: (el: AnyFieldMetadata) => boolean,
  ): Maybe<AnyFieldMetadata> {
    const model = EntityMetadata.get(ctor);
    return model && EntityMetadata.findField(model, predicate);
  }

  /**
   * Returns the property names of the fields, optionally only those for
   * which `filter` returns true.
   *
   * @see {@link EntityMetadata.getFieldNames}
   */
  export function getFieldNames(
    ctor: Type,
    filter?: (el: AnyFieldMetadata) => boolean,
  ): string[] {
    const model = EntityMetadata.get(ctor);
    return (model && EntityMetadata.getFieldNames(model, filter)) || [];
  }

  /**
   * Returns the property names of the column fields.
   *
   * @see {@link EntityMetadata.getColumnFieldNames}
   */
  export function getColumnFieldNames(ctor: Type): string[] {
    const model = EntityMetadata.get(ctor);
    return (model && EntityMetadata.getColumnFieldNames(model)) || [];
  }

  /**
   * Returns the property names of the embedded fields.
   *
   * @see {@link EntityMetadata.getEmbeddedFieldNames}
   */
  export function getEmbeddedFieldNames(ctor: Type): string[] {
    const model = EntityMetadata.get(ctor);
    return (model && EntityMetadata.getEmbeddedFieldNames(model)) || [];
  }

  /**
   * Returns the property names of the association fields.
   *
   * @see {@link EntityMetadata.getAssociationFieldNames}
   */
  export function getAssociationFieldNames(ctor: Type): string[] {
    const model = EntityMetadata.get(ctor);
    return (model && EntityMetadata.getAssociationFieldNames(model)) || [];
  }

  /**
   * Returns the property names of the fields that are not associations.
   *
   * @see {@link EntityMetadata.getNonAssociationFieldNames}
   */
  export function getNonAssociationFieldNames(ctor: Type): string[] {
    const model = EntityMetadata.get(ctor);
    return (model && EntityMetadata.getNonAssociationFieldNames(model)) || [];
  }

  /**
   * Returns the property names of the column fields used in an INSERT
   * (not `noInsert`).
   *
   * @see {@link EntityMetadata.getInsertColumnNames}
   */
  export function getInsertColumnNames(ctor: Type): string[] {
    const model = EntityMetadata.get(ctor);
    return (model && EntityMetadata.getInsertColumnNames(model)) || [];
  }

  /**
   * Returns the property names of the column fields used in an UPDATE
   * (not `noUpdate`).
   *
   * @see {@link EntityMetadata.getUpdateColumnNames}
   */
  export function getUpdateColumnNames(ctor: Type): string[] {
    const model = EntityMetadata.get(ctor);
    return (model && EntityMetadata.getUpdateColumnNames(model)) || [];
  }

  /**
   * Returns the primary-key index, or `undefined` if there is none.
   * Unlike the other read helpers, this creates empty entity metadata on
   * `ctor` if it has none.
   *
   * @see {@link EntityMetadata.getPrimaryIndex}
   */
  export function getPrimaryIndex(ctor: Type): Maybe<IndexMetadata> {
    const model = EntityMetadata.define(ctor);
    return EntityMetadata.getPrimaryIndex(model);
  }

  /**
   * Returns the column fields of the primary key, in key order. Unlike the
   * other read helpers, this creates empty entity metadata on `ctor` if it
   * has none.
   *
   * @throws Error If a primary-key column is not a column field of the entity.
   * @see {@link EntityMetadata.getPrimaryIndexColumns}
   */
  export function getPrimaryIndexColumns(ctor: Type): ColumnFieldMetadata[] {
    const model = EntityMetadata.define(ctor);
    return EntityMetadata.getPrimaryIndexColumns(model);
  }

  /**
   * Copies the prototype members and the entity metadata (fields, indexes,
   * foreign keys, listeners) of one or more entity classes into
   * `derivedCtor`, and returns `derivedCtor`. Use it when a class cannot
   * `extends` all of its sources.
   *
   * @param derivedCtor - The class to change.
   * @returns `derivedCtor`, typed as the combination of all classes.
   *
   * @example
   * ```ts
   * Entity.mixin(Customer, Timestamps);
   * ```
   */
  export function mixin<A, B>(
    derivedCtor: Type<A>,
    baseB: Type<B>,
  ): Type<A & B>;
  export function mixin<A, B, C>(
    derivedCtor: Type<A>,
    baseB: Type<B>,
    baseC: Type<C>,
  ): Type<A & B & C>;
  export function mixin<A, B, C, D>(
    derivedCtor: Type<A>,
    baseB: Type<B>,
    baseC: Type<C>,
    baseD: Type<D>,
  ): Type<A & B & C & D>;
  export function mixin<A, B, C, D, E>(
    derivedCtor: Type<A>,
    baseB: Type<B>,
    baseC: Type<C>,
    baseD: Type<D>,
    baseE: Type<E>,
  ): Type<A & B & C & D & E>;
  export function mixin<A, B, C, D, E, F>(
    derivedCtor: Type<A>,
    baseB: Type<B>,
    baseC: Type<C>,
    baseD: Type<D>,
    baseE: Type<E>,
    baseF: Type<F>,
  ): Type<A & B & C & D & E & F>;
  export function mixin(derivedCtor: any, ...bases: Type[]) {
    for (const base of bases) {
      if (!base) continue;
      applyMixins(derivedCtor, base);
      const srcMeta = EntityMetadata.get(base);
      if (srcMeta) {
        const trgMeta = EntityMetadata.define(derivedCtor);
        EntityMetadata.mixin(trgMeta, srcMeta);
      }
    }
    return derivedCtor;
  }

  /**
   * Creates a new entity class with only the given properties of
   * `classRef`, in its prototype and its entity metadata. Like TypeScript's
   * `Pick<T, K>`. Keys match case-insensitively.
   *
   * @param classRef - The source entity class.
   * @param keys - The properties to keep.
   * @returns The new class.
   *
   * @example
   * ```ts
   * const CustomerSummary = Entity.Pick(Customer, ['id', 'givenName']);
   * ```
   */
  export function Pick<T, K extends keyof T>(
    classRef: Type<T>,
    keys: readonly K[],
  ): Type<Pick<T, (typeof keys)[number]>> {
    const PickEntityClass = class {
      constructor(...args: any[]) {
        applyConstructorProperties(this, classRef, args);
      }
    };
    const pickKeys = (keys as unknown as string[]).map(x => x.toLowerCase());
    const filter = k => pickKeys.includes(k.toLowerCase());
    applyMixins(PickEntityClass, classRef, filter);
    const srcMeta = EntityMetadata.get(classRef);
    if (srcMeta) {
      const trgMeta = EntityMetadata.define(PickEntityClass);
      EntityMetadata.mixin(trgMeta, srcMeta, filter);
    }
    return PickEntityClass as Type<Pick<T, (typeof keys)[number]>>;
  }

  /**
   * Creates a new entity class with all properties of `classRef` except the
   * given ones, in its prototype and its entity metadata. Like TypeScript's
   * `Omit<T, K>`. Keys match case-insensitively.
   *
   * @param classRef - The source entity class.
   * @param keys - The properties to leave out.
   * @returns The new class.
   *
   * @example
   * ```ts
   * const CustomerInput = Entity.Omit(Customer, ['createdAt', 'updatedAt']);
   * ```
   */
  export function Omit<T, K extends keyof T>(
    classRef: Type<T>,
    keys: readonly K[],
  ): Type<Omit<T, (typeof keys)[number]>> {
    const OmitEntityClass = class {
      constructor(...args: any[]) {
        applyConstructorProperties(this, classRef, args);
      }
    };
    const omitKeys = (keys as unknown as string[]).map(x => x.toLowerCase());
    const filter = k => !omitKeys.includes(k.toLowerCase());
    applyMixins(OmitEntityClass, classRef, filter);
    const srcMeta = EntityMetadata.get(classRef);
    if (srcMeta) {
      const trgMeta = EntityMetadata.define(OmitEntityClass);
      EntityMetadata.mixin(trgMeta, srcMeta, filter);
    }
    return OmitEntityClass as Type<Omit<T, (typeof keys)[number]>>;
  }

  /**
   * Creates a new entity class that combines the properties of all given
   * entity classes, in its prototype and its entity metadata. Like
   * `mixin`, but it builds a new class instead of changing one.
   *
   * @returns The new class.
   *
   * @example
   * ```ts
   * const CustomerWithTimestamps = Entity.Union(Customer, Timestamps);
   * ```
   */
  export function Union<A, B>(baseA: Type<A>, baseB: Type<B>): Type<A & B>;
  export function Union<A, B, C>(
    baseA: Type<A>,
    baseB: Type<B>,
    baseC: Type<C>,
  ): Type<A & B & C>;
  export function Union<A, B, C, D>(
    baseA: Type<A>,
    baseB: Type<B>,
    baseC: Type<C>,
    baseD: Type<D>,
  ): Type<A & B & C & D>;
  export function Union<A, B, C, D, E>(
    baseA: Type<A>,
    baseB: Type<B>,
    baseC: Type<C>,
    baseD: Type<D>,
    baseE: Type<E>,
  ): Type<A & B & C & D & E>;
  export function Union<A, B, C, D, E, F>(
    baseA: Type<A>,
    baseB: Type<B>,
    baseC: Type<C>,
    baseD: Type<D>,
    baseE: Type<E>,
    baseF: Type<F>,
  ): Type<A & B & C & D & E & F>;
  export function Union(...bases: Type[]) {
    const UnionClass = class {
      constructor(...args: any[]) {
        for (const c of bases) applyConstructorProperties(this, c, args);
      }
    };
    for (const base of bases) {
      applyMixins(UnionClass, base);
      const srcMeta = EntityMetadata.get(base);
      if (srcMeta) {
        const trgMeta = EntityMetadata.define(UnionClass);
        EntityMetadata.mixin(trgMeta, srcMeta);
      }
    }
    return UnionClass;
  }
}

/**
 * Copies own-properties set by `sourceClass`'s constructor (invoked with
 * `constructorArgs`, on a throwaway instance) onto `target`, used by
 * `Pick`/`Omit`/`Union`'s generated classes to replicate a source entity's
 * constructor-assigned instance properties without actually extending it.
 * Swallows any error from constructing `sourceClass` (e.g. if it requires
 * arguments incompatible with `constructorArgs`).
 */
function applyConstructorProperties(
  target: any,
  sourceClass: Type,
  constructorArgs: any[],
  isPropertyInherited?: (key: string) => boolean,
) {
  try {
    const tempInstance = new sourceClass(...constructorArgs);
    const keys = Object.getOwnPropertyNames(tempInstance);
    for (const key of keys) {
      const srcDesc = Object.getOwnPropertyDescriptor(tempInstance, key);
      const trgDesc = Object.getOwnPropertyDescriptor(target, key);
      if (
        !srcDesc ||
        trgDesc ||
        (isPropertyInherited && !isPropertyInherited(key))
      )
        continue;
      Object.defineProperty(target, key, srcDesc);
    }
  } catch {
    //
  }
}
