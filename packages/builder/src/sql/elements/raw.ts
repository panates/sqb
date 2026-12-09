import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

// Implementation class behind the exported `Raw`; the docs are on `export interface Raw`.
class RawClass extends SqlElement {
  /** @internal */
  _text!: string;

  get _type(): SerializationType {
    return SerializationType.RAW;
  }

  /** Writes the text unchanged. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    return ctx.serialize(this._type, this._text, () => this._text);
  }
}

/** Call and construct signatures of {@link Raw}. */
export interface RawCtor {
  /**
   * Creates a raw SQL fragment.
   *
   * @param str - The SQL text, written as it is.
   */
  new (str: string): Raw;
  /**
   * Creates a raw SQL fragment.
   *
   * @param str - The SQL text, written as it is.
   */
  (str: string): Raw;
  /** @internal */
  prototype: Raw;
}

/**
 * Creates a raw SQL fragment. Callable with or without `new`.
 *
 * @see {@link RawCtor} for the parameters.
 */
export const Raw = function (this: Raw, str: string) {
  if (!(this instanceof Raw)) return new Raw(str);
  SqlElement.call(this);
  this._text = str;
} as RawCtor;

Raw.prototype = RawClass.prototype;
Raw.prototype.constructor = Raw;

/**
 * A piece of SQL written into the generated statement exactly as given, with
 * no parsing and no escaping. Use it for SQL the builder does not model.
 *
 * Never build the text from untrusted input: it is not escaped. Pass values
 * as {@link Param} elements instead.
 *
 * Create one with {@link Raw}, with or without `new`.
 *
 * @example
 * ```ts
 * Select(Raw("'John''s Bike' f1")).from('table1');
 * // select 'John''s Bike' f1 from table1
 * ```
 */
export interface Raw extends RawClass {}
