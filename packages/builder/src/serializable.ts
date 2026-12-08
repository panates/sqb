import type { SerializationType } from './enums.js';
import type { SerializeContext } from './serialize-context.js';

/**
 * Base of every element that can be written as SQL: the queries, the
 * columns and expressions, and the operators. {@link isSqlElement} checks
 * for it.
 */
export interface SqlElement {
  /** The kind of the element. Type guards and serializer extensions check it. */
  _type: SerializationType;

  /**
   * Writes the element as SQL text. `generate()` calls it for every element
   * of the query; you do not call it yourself. An element passes its parts
   * to {@link SerializeContext.serialize}, so that serializer extensions can
   * replace how they are written.
   *
   * @param ctx - The context of the running `generate()` call.
   * @returns The SQL text, or an empty string when the element writes nothing.
   */
  _serialize(ctx: SerializeContext): string;
}

/** Call and construct signatures of {@link SqlElement}. */
export interface SqlElementCtor {
  /**
   * Base constructor that every element calls. Cannot be used on its own.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  new (): SqlElement;
  /**
   * Base constructor that every element calls. Cannot be used on its own.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  (): SqlElement;
  /** @internal */
  prototype: SqlElement;
}

/**
 * Base of every element that can be written as SQL. Cannot be used on its
 * own.
 *
 * @see {@link SqlElementCtor} for the signatures.
 */
export const SqlElement = function (this: SqlElement) {
  if (!this) return new SqlElement();
  if (this.constructor === SqlElement) {
    throw new TypeError('SqlElement is abstract and cannot be instantiated');
  }
} as SqlElementCtor;

/* Backward compatibility */
/**
 * Former name of {@link SqlElement}.
 *
 * @deprecated Use {@link SqlElement}.
 */
export const Serializable = SqlElement;
/**
 * Former name of {@link SqlElement}.
 *
 * @deprecated Use {@link SqlElement}.
 */
export type Serializable = SqlElement;
