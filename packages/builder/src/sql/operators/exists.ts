import { OperatorType } from '../../enums.js';
import { SerializeContext } from '../../serialize-context.js';
import { isRaw, isSelect } from '../../type-guards.js';
import type { Raw } from '../elements/index.js';
import type { Select } from '../select.js';
import { CompOperator } from './comp-operator.js';

// Implementation class behind the exported `Exists`; the docs are on `export interface Exists`.
class ExistsClass extends CompOperator {
  /** Writes the check as `exists <subquery>`. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const left = this.__serializeItem(ctx, this._left);
    if (this._isArray) left.isArray = true;
    const o: any = {
      operatorType: this._operatorType,
      symbol: this._symbol,
      left,
    };
    return this.__serialize(ctx, o);
  }

  /**
   * Default fallback: `<symbol> <left.expression>`.
   * @internal
   */
  __defaultSerialize(ctx: SerializeContext, o: any) {
    return o.left.expression ? o.symbol + ' ' + o.left.expression : '';
  }
}

/** Call and construct signatures of {@link Exists}. */
export interface ExistsCtor {
  /**
   * Creates a `EXISTS` check.
   *
   * @param query - The sub-query, as a {@link Select} or a {@link Raw}.
   * @throws TypeError If `query` is not a `Select` or a `Raw`.
   */
  new (query: Select | Raw): Exists;
  /**
   * Creates a `EXISTS` check.
   *
   * @param query - The sub-query, as a {@link Select} or a {@link Raw}.
   * @throws TypeError If `query` is not a `Select` or a `Raw`.
   */
  (query: Select | Raw): Exists;
  /** @internal */
  prototype: Exists;
}

/**
 * Creates a `EXISTS` check. Callable with or without `new`.
 *
 * @see {@link ExistsCtor} for the parameters.
 */
export const Exists = function (this: Exists, query: Select | Raw) {
  if (!(this instanceof Exists)) return new Exists(query);
  CompOperator.call(this, query);
  this._operatorType = OperatorType.exists;
  this._symbol = 'exists';
  if (!(typeof query === 'object' && (isSelect(query) || isRaw(query)))) {
    throw new TypeError('You must provide a Select or Raw in `exists()`');
  }
} as ExistsCtor;

Exists.prototype = ExistsClass.prototype;
Exists.prototype.constructor = Exists;

/**
 * A `EXISTS` check on a sub-query, written as `exists (subquery)`. A
 * {@link Select} is put in parentheses; a {@link Raw} is written as it is,
 * so include the parentheses in its text.
 *
 * Create one with {@link Exists}, with or without `new`. In a plain-object
 * condition, use the key `exists` with a `Select` value.
 *
 * @example
 * ```ts
 * const hasOrders = Select()
 *   .from('orders')
 *   .where(Eq('customer_id', Field('customers.id')));
 *
 * Select().from('customers').where(Exists(hasOrders));
 * // select * from customers where exists (select * from orders where customer_id = customers.id)
 *
 * Select().from('customers').where({ exists: Select().from('orders') });
 * // select * from customers where exists (select * from orders)
 * ```
 */
export interface Exists extends ExistsClass {}
