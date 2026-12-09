import { OperatorType } from '../../enums.js';
import type { Raw } from '../elements/index.js';
import type { Select } from '../select.js';
import { Exists } from './exists.js';

// Implementation class behind the exported `NotExists`; the docs are on `export interface NotExists`.
class NotExistsClass extends Exists {}

/** Call and construct signatures of {@link NotExists}. */
export interface NotExistsCtor {
  /**
   * Creates a `NOT EXISTS` check.
   *
   * @param query - The sub-query, as a {@link Select} or a {@link Raw}.
   * @throws TypeError If `query` is not a `Select` or a `Raw`.
   */
  new (query: Select | Raw): NotExists;
  /**
   * Creates a `NOT EXISTS` check.
   *
   * @param query - The sub-query, as a {@link Select} or a {@link Raw}.
   * @throws TypeError If `query` is not a `Select` or a `Raw`.
   */
  (query: Select | Raw): NotExists;
  /** @internal */
  prototype: NotExists;
}

/**
 * Creates a `NOT EXISTS` check. Callable with or without `new`.
 *
 * @see {@link NotExistsCtor} for the parameters.
 */
export const NotExists = function (this: NotExists, query: Select | Raw) {
  if (!(this instanceof NotExists)) return new NotExists(query);
  Exists.call(this, query);
  this._operatorType = OperatorType.notExists;
  this._symbol = 'not exists';
} as NotExistsCtor;

NotExists.prototype = NotExistsClass.prototype;
NotExists.prototype.constructor = NotExists;

/**
 * A `NOT EXISTS` check on a sub-query, written as `not exists (subquery)`. A
 * {@link Select} is put in parentheses; a {@link Raw} is written as it is,
 * so include the parentheses in its text.
 *
 * Create one with {@link NotExists}, with or without `new`. In a plain-object
 * condition, use the key `'!exists'` with a `Select` value.
 *
 * @example
 * ```ts
 * const hasOrders = Select()
 *   .from('orders')
 *   .where(Eq('customer_id', Field('customers.id')));
 *
 * Select().from('customers').where(NotExists(hasOrders));
 * // select * from customers where not exists (select * from orders where customer_id = customers.id)
 *
 * Select().from('customers').where({ '!exists': Select().from('orders') });
 * // select * from customers where not exists (select * from orders)
 * ```
 */
export interface NotExists extends NotExistsClass {}
