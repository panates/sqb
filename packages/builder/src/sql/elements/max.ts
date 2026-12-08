import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';

/**
 * A `MAX(expr)` aggregate expression. Construct via the exported
 * {@link Max} factory rather than this class directly.
 */
class MaxClass extends SqlElement {
  _expression: any;
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.MAX_STATEMENT;
  }

  /**
   * Sets an alias for this expression when used as a `SELECT` column.
   */
  as(alias: string): this {
    this._alias = alias;
    return this;
  }

  /**
   * Serializes as `max(expr)`, or an empty string if no expression was given.
   */
  _serialize(ctx: SerializeContext): string {
    if (!this._expression) return '';
    const q = ctx.anyToSQL(this._expression);

    return ctx.serialize(this._type, q, () => this.__defaultSerialize(ctx, q));
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    return 'max(' + o + ')' + (this._alias ? ' ' + this._alias : '');
  }
}

export interface MaxCtor {
  new (expression: any): Max;
  (expression: any): Max;
  prototype: Max;
}

/**
 * Creates a `MAX(...)` aggregate expression. Callable with or without `new`.
 *
 * @param expression - The column/expression to aggregate; converted via `ctx.anyToSQL(...)`.
 */
export const Max = function (this: Max, expression: any) {
  if (!(this instanceof Max)) return new Max(expression);
  SqlElement.call(this);
  this._expression = expression;
} as MaxCtor;

Max.prototype = MaxClass.prototype;
Max.prototype.constructor = Max;

export interface Max extends MaxClass {}
