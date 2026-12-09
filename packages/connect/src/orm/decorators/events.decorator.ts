import { EntityMetadata } from '../model/entity-metadata.js';

/**
 * Method decorator that adds the method to the entity's `'before-insert'`
 * listeners (`EntityMetadata.eventListeners`).
 *
 * The listeners are stored as metadata only: `Repository` methods do not
 * call them.
 *
 * @throws Error If applied to a symbol-keyed member, or to a member that is not a method.
 *
 * @example
 * ```ts
 * class Customer {
 *   @BeforeInsert()
 *   onEvent(): void {
 *     // ...
 *   }
 * }
 * ```
 */
export function BeforeInsert(): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error(
        'BeforeInsert() decorator can be used for string property keys only',
      );
    const model = EntityMetadata.define(target.constructor);
    const fn = target.constructor.prototype[propertyKey];
    EntityMetadata.addEventListener(model, 'before-insert', fn);
  };
}

/**
 * Method decorator that adds the method to the entity's `'before-update'`
 * listeners (`EntityMetadata.eventListeners`).
 *
 * The listeners are stored as metadata only: `Repository` methods do not
 * call them.
 *
 * @throws Error If applied to a symbol-keyed member, or to a member that is not a method.
 *
 * @example
 * ```ts
 * class Customer {
 *   @BeforeUpdate()
 *   onEvent(): void {
 *     // ...
 *   }
 * }
 * ```
 */
export function BeforeUpdate(): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error(
        'BeforeUpdate() decorator can be used for string property keys only',
      );
    const model = EntityMetadata.define(target.constructor);
    const fn = target.constructor.prototype[propertyKey];
    EntityMetadata.addEventListener(model, 'before-update', fn);
  };
}

/**
 * Method decorator that adds the method to the entity's `'before-destroy'`
 * listeners (`EntityMetadata.eventListeners`).
 *
 * The listeners are stored as metadata only: `Repository` methods do not
 * call them.
 *
 * @throws Error If applied to a symbol-keyed member, or to a member that is not a method.
 *
 * @example
 * ```ts
 * class Customer {
 *   @BeforeDestroy()
 *   onEvent(): void {
 *     // ...
 *   }
 * }
 * ```
 */
export function BeforeDestroy(): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error(
        'BeforeDestroy() decorator can be used for string property keys only',
      );
    const model = EntityMetadata.define(target.constructor);
    const fn = target.constructor.prototype[propertyKey];
    EntityMetadata.addEventListener(model, 'before-destroy', fn);
  };
}

/**
 * Method decorator that adds the method to the entity's `'after-insert'`
 * listeners (`EntityMetadata.eventListeners`).
 *
 * The listeners are stored as metadata only: `Repository` methods do not
 * call them.
 *
 * @throws Error If applied to a symbol-keyed member, or to a member that is not a method.
 *
 * @example
 * ```ts
 * class Customer {
 *   @AfterInsert()
 *   onEvent(): void {
 *     // ...
 *   }
 * }
 * ```
 */
export function AfterInsert(): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error(
        'AfterInsert() decorator can be used for string property keys only',
      );
    const model = EntityMetadata.define(target.constructor);
    const fn = target.constructor.prototype[propertyKey];
    EntityMetadata.addEventListener(model, 'after-insert', fn);
  };
}

/**
 * Method decorator that adds the method to the entity's `'after-update'`
 * listeners (`EntityMetadata.eventListeners`).
 *
 * The listeners are stored as metadata only: `Repository` methods do not
 * call them.
 *
 * @throws Error If applied to a symbol-keyed member, or to a member that is not a method.
 *
 * @example
 * ```ts
 * class Customer {
 *   @AfterUpdate()
 *   onEvent(): void {
 *     // ...
 *   }
 * }
 * ```
 */
export function AfterUpdate(): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error(
        'AfterUpdate() decorator can be used for string property keys only',
      );
    const model = EntityMetadata.define(target.constructor);
    const fn = target.constructor.prototype[propertyKey];
    EntityMetadata.addEventListener(model, 'after-update', fn);
  };
}

/**
 * Method decorator that adds the method to the entity's `'after-destroy'`
 * listeners (`EntityMetadata.eventListeners`).
 *
 * The listeners are stored as metadata only: `Repository` methods do not
 * call them.
 *
 * @throws Error If applied to a symbol-keyed member, or to a member that is not a method.
 *
 * @example
 * ```ts
 * class Customer {
 *   @AfterDestroy()
 *   onEvent(): void {
 *     // ...
 *   }
 * }
 * ```
 */
export function AfterDestroy(): PropertyDecorator {
  return (target: Object, propertyKey: string | symbol): void => {
    if (typeof propertyKey !== 'string')
      throw new Error(
        'AfterDestroy() decorator can be used for string property keys only',
      );
    const model = EntityMetadata.define(target.constructor);
    const fn = target.constructor.prototype[propertyKey];
    EntityMetadata.addEventListener(model, 'after-destroy', fn);
  };
}
