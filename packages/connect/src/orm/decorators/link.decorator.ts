import type { Type } from 'ts-gems';
import type { AssociationFieldOptions } from '../model/association-field-metadata.js';
import { EntityMetadata } from '../model/entity-metadata.js';
import { LinkChain } from '../model/link-chain.js';
import type { TypeThunk } from '../orm.type.js';

/** Arguments for one hop of a `@Link().toOne(...)` or `.toMany(...)` chain. */
export type LinkArgs<T> = {
  /** The key property on this side of the hop (the decorated entity for the first hop). Resolved if omitted. */
  sourceKey?: string;
  /** The key property on the target entity. Resolved if omitted. */
  targetKey?: keyof T;
  /** Extra conditions on the target rows, in `Repository` filter syntax. */
  where?: object | object[];
};

/** The decorator returned by `@Link(...)`. Call `.toOne()` or `.toMany()` on it to set the target; call them again to add hops. */
export type LinkPropertyDecorator = PropertyDecorator & {
  /**
   * Sets a to-one target on the first call; adds a to-one hop on later calls.
   *
   * @param type - The target entity class, or a function that returns it (to avoid circular imports).
   * @param args - Key properties and extra conditions for this hop.
   * @returns The same decorator, for chaining.
   */
  toOne<T>(type: TypeThunk<T>, args?: LinkArgs<T>): LinkPropertyDecorator;

  /**
   * Sets a to-many target on the first call; adds a to-many hop on later calls.
   *
   * @param type - The target entity class, or a function that returns it (to avoid circular imports).
   * @param args - Key properties and extra conditions for this hop.
   * @returns The same decorator, for chaining.
   */
  toMany<T>(type: TypeThunk<T>, args?: LinkArgs<T>): LinkPropertyDecorator;
};

/**
 * Property decorator that declares a relation to another entity's rows.
 * The find methods load a to-one relation with a JOIN and a to-many
 * relation with a separate query.
 *
 * Set the target with `.toOne(Type)` or `.toMany(Type)`. Each further
 * `.toOne()` or `.toMany()` call adds a hop, for a relation through other
 * entities. A bare `@Link()` uses `.toOne()` with the property's
 * TypeScript type, which must be an entity class; this needs
 * `emitDecoratorMetadata`.
 *
 * A `sourceKey` or `targetKey` you give is used. A key you leave out
 * comes from a `@ForeignKey` between the two entities, or else a naming
 * convention (see {@link Association}).
 *
 * @param options - `hidden` and `exclusive`.
 * @throws TypeError If applied to a symbol-keyed property; if `@Link()` has no `.toOne()`/`.toMany()` and the property type is missing, an array, or not an entity class; or if the property type is an array and the relation is to-one, or the other way round (checked only with decorator metadata).
 *
 * @example
 * ```ts
 * @Entity('customers')
 * class Customer {
 *   @Link({ exclusive: true })
 *   declare readonly country?: Country;
 *
 *   @(Link().toOne(CustomerVip, { sourceKey: 'id', targetKey: 'customerId' }))
 *   declare readonly vipDetails?: CustomerVip;
 *
 *   @(Link().toMany(Order, { where: { status: 'open' } }))
 *   declare readonly openOrders?: Order[];
 * }
 * ```
 */
export function Link(options?: AssociationFieldOptions): LinkPropertyDecorator {
  let root: LinkChain<any>;
  let chain: LinkChain<any>;

  const fn: LinkPropertyDecorator = (
    target: Object,
    propertyKey: string | symbol,
  ): void => {
    if (typeof propertyKey !== 'string')
      throw new TypeError('Symbol properties are not allowed');
    const reflectType = Reflect.getMetadata('design:type', target, propertyKey);
    if (!root) {
      if (!reflectType) {
        throw new TypeError(
          `Can't get type information of "${propertyKey}". Please define entity type with .toOne() or .toMany()`,
        );
      }
      if (reflectType === Array) {
        throw new TypeError(
          `Can't get type information while it is an array. Please define entity type`,
        );
      }
      if (!EntityMetadata.get(reflectType))
        throw new TypeError(
          `No entity metadata found for type "${reflectType}"`,
        );
      fn.toOne(reflectType);
    }
    // Without emitDecoratorMetadata there is no reflected type, and the
    // explicit .toOne()/.toMany() call alone states the shape.
    if (reflectType && reflectType !== Array && root.first.returnsMany()) {
      throw new TypeError(
        `Link returns single instance however property type is an array`,
      );
    }
    if (reflectType === Array && !root.first.returnsMany()) {
      throw new TypeError(
        `Link returns array of instances however property type is not an array`,
      );
    }
    const entity = EntityMetadata.define(target.constructor as Type);
    // @ts-ignore
    // noinspection JSConstantReassignment
    root.first.source = entity.ctor;
    EntityMetadata.defineAssociationField(
      entity,
      propertyKey,
      root.first,
      options,
    );
  };

  fn.toOne = <T>(type: TypeThunk<T>, args?: LinkArgs<T>) => {
    if (chain) {
      chain = chain.linkToOne(type, args?.targetKey, args?.sourceKey);
      if (args?.where) chain.where(args.where);
      return fn;
    }
    root = linkToOne(type, args?.targetKey, args?.sourceKey);
    chain = root;
    if (args?.where) chain.where(args.where);
    return fn;
  };

  fn.toMany = <T>(type: TypeThunk<T>, args?: LinkArgs<T>) => {
    if (chain) {
      chain = chain.linkToMany(type, args?.targetKey, args?.sourceKey);
      if (args?.where) chain.where(args.where);
      return fn;
    }
    root = linkToMany(type, args?.targetKey, args?.sourceKey);
    chain = root;
    if (args?.where) chain.where(args.where);
    return fn;
  };
  return fn;
}

/** Creates a to-one {@link LinkChain}. */
function linkToOne<T>(
  type: TypeThunk<T>,
  targetKey?: keyof T,
  sourceKey?: string,
): LinkChain<T> {
  return new LinkChain<T>(type, targetKey, sourceKey);
}

/** Creates a to-many {@link LinkChain}. */
function linkToMany<T>(
  type: TypeThunk<T>,
  targetKey?: keyof T,
  sourceKey?: string,
): LinkChain<T> {
  return new LinkChain<T>(type, targetKey, sourceKey, true);
}
