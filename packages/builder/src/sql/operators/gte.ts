import { OperatorType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { CompOperator } from './comp-operator.js';

/** A `>=` (greater than or equal) comparison. Construct via the exported {@link Gte} factory rather than this class directly. */
class GteClass extends CompOperator {}

export interface GteCtor {
  new (left: string | SqlElement, right?: any): Gte;
  (left: string | SqlElement, right?: any): Gte;
  prototype: Gte;
}

/**
 * Creates a `>=` comparison (`left >= right`). Callable with or without `new`.
 *
 * @param left - A `field[]` expression string (`[]` suffix marks it as an array field), or a {@link SqlElement}.
 * @param right - The value (or {@link SqlElement}) to compare against.
 * @throws {@link TypeError} If `left` is a string that doesn't match the expected expression format.
 */
export const Gte = function (
  this: Gte,
  left: string | SqlElement,
  right?: any,
) {
  if (!(this instanceof Gte)) return new Gte(left, right);
  CompOperator.call(this, left, right);
  this._operatorType = OperatorType.gte;
  this._symbol = '>=';
  if (typeof left === 'string') {
    const m = left.match(/^([\w\\.$]+)(\[])?/);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  }
} as GteCtor;

Gte.prototype = GteClass.prototype;
Gte.prototype.constructor = Gte;

export interface Gte extends GteClass {}
