import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

// Implementation class behind the exported `Sequence`; the docs are on `export interface Sequence`.
class SequenceClass extends SqlElement {
  /** @internal */
  _expression!: string;
  /** @internal */
  _next!: boolean;
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.SEQUENCE_GETTER_STATEMENT;
  }

  /**
   * Chooses between the next value and the current value.
   *
   * @param value - `true` for `nextval` (advances the sequence), `false` for `currval`.
   * @returns This expression, for chaining.
   */
  next(value: boolean): this {
    this._next = value;
    return this;
  }

  /**
   * Sets the alias, written after the expression when it is a column of a
   * {@link Select}.
   *
   * @param alias - The column alias.
   * @returns This expression, for chaining.
   */
  as(alias: string): this {
    this._alias = alias;
    return this;
  }

  /** Writes the expression, or nothing when the name is empty. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    if (!this._expression) return '';

    const q = {
      genName: this._expression,
      next: this._next,
      alias: this._alias,
    };
    return ctx.serialize(this._type, q, () => this.__defaultSerialize(ctx, q));
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    return (
      (o.next ? 'nextval' : 'currval') +
      '(' +
      ctx.anyToSQL(String(o.genName)) +
      ')' +
      (o.alias ? ' ' + o.alias : '')
    );
  }
}

/** Call and construct signatures of {@link Sequence}. */
export interface SequenceCtor {
  /**
   * Creates a sequence value.
   *
   * @param expression - The sequence name. It is written as a quoted string literal, so quotes in it are escaped.
   * @param next - `true` for the next value (`nextval`). Omitted or `false` for the current value (`currval`).
   */
  new (expression: string, next?: boolean): Sequence;
  /**
   * Creates a sequence value.
   *
   * @param expression - The sequence name. It is written as a quoted string literal, so quotes in it are escaped.
   * @param next - `true` for the next value (`nextval`). Omitted or `false` for the current value (`currval`).
   */
  (expression: string, next?: boolean): Sequence;
  /** @internal */
  prototype: Sequence;
}

/**
 * Creates a sequence value. Callable with or without `new`.
 *
 * @see {@link SequenceCtor} for the parameters.
 */
export const Sequence = function (
  this: Sequence,
  expression: string,
  next?: boolean,
) {
  if (!(this instanceof Sequence)) return new Sequence(expression, next);
  SqlElement.call(this);
  this._expression = expression;
  this._next = !!next;
} as SequenceCtor;

Sequence.prototype = SequenceClass.prototype;
Sequence.prototype.constructor = Sequence;

/**
 * A sequence value, written as `nextval('name')` or `currval('name')`,
 * followed by the alias. Dialects without these functions write their own
 * form.
 *
 * Create one with {@link Sequence}, with or without `new`.
 *
 * @example
 * ```ts
 * Insert('customers', { id: Sequence('customers_id_seq', true), name: 'Jane' });
 * // insert into customers (id, name) values (nextval('customers_id_seq'), 'Jane')
 *
 * Sequence('customers_id_seq').next(true).as('id');
 * // nextval('customers_id_seq') id
 * ```
 */
export interface Sequence extends SequenceClass {}
