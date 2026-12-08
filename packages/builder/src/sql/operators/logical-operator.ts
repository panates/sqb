import isPlainObject from 'putil-isplainobject';
import { SerializationType } from '../../enums.js';
import { printArray } from '../../helpers.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import {
  isCompOperator,
  isLogicalOperator,
  isNot,
  isRaw,
} from '../../type-guards.js';
import { Operator } from './operator.js';

// noinspection RegExpUnnecessaryNonCapturingGroup
const COMPARE_LEFT_PATTERN = /^([\w\\.$]+(?:\[])?) *(.*)$/;

/**
 * Base of {@link And} and {@link Or}: a group of conditions joined with the
 * operator's keyword, written in parentheses when it is nested.
 *
 * Besides operator elements and {@link Raw}, a group accepts plain-object
 * conditions. Each own property of the object becomes one condition:
 *
 * - `{ column: value }` is an `=` comparison. When `value` is an array it is
 *   an `IN` comparison.
 * - `{ 'column op': value }` uses the operator `op`, looked up in
 *   {@link OperatorsMap}, for example `{ 'age >': 18 }` or
 *   `{ 'name like': 'J%' }`. Before an operator that starts with a symbol,
 *   such as `>` or `!in`, the space may be left out: `{ 'age>': 18 }`.
 * - `{ and: [...] }` and `{ or: [...] }` add a nested group; the key is not
 *   case-sensitive. The value is one condition or an array of them.
 * - `{ exists: subQuery }` and `{ '!exists': subQuery }` add an
 *   {@link Exists} or {@link NotExists} check.
 *
 * @example
 * ```ts
 * Select()
 *   .from('customers')
 *   .where({ 'age >': 18, or: [{ country: 'US' }, { country: 'CA' }] });
 * // select * from customers where age > 18 and (country = 'US' or country = 'CA')
 * ```
 */
export interface LogicalOperator extends Operator {
  /** @internal */
  _items: SqlElement[];

  /**
   * Adds one or more conditions to the group.
   *
   * @param expressions - Operator elements, {@link Raw} elements, nested groups, or plain-object conditions. Falsy values are skipped.
   * @returns This group, for chaining.
   * @throws TypeError If an argument is not an operator, a `Raw` or a plain object, or an object key does not start with a column name.
   * @throws Error If an object key names an operator that {@link OperatorsMap} does not have.
   *
   * @example
   * ```ts
   * And().add(Eq('id', 1), { name: 'John' });
   * ```
   */
  add(...expressions: (LogicalOperator | any)[]): this;
  /** Writes the conditions joined with `and` or `or`. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string;
}

/** Call and construct signatures of {@link LogicalOperator}. */
export interface LogicalOperatorCtor {
  /**
   * Base constructor that {@link And} and {@link Or} call. Use one of them
   * instead.
   *
   * @param expressions - The first conditions; see {@link LogicalOperator.add}.
   * @throws TypeError If called directly rather than through `And` or `Or`.
   */
  new (...expressions: any[]): LogicalOperator;
  /**
   * Base constructor that {@link And} and {@link Or} call. Use one of them
   * instead.
   *
   * @param expressions - The first conditions; see {@link LogicalOperator.add}.
   * @throws TypeError If called directly rather than through `And` or `Or`.
   */
  (...expressions: any[]): LogicalOperator;
  /** @internal */
  prototype: LogicalOperator;
}

/*
 * Expands a plain object condition (e.g. `{ 'age >': 18 }`) into one
 * operator instance per own-property, resolving each key against the
 * operator table attached to `LogicalOperator` (see `op.ns.ts`).
 * Throws Error if a key resolves to an unknown operator, and TypeError if a
 * key does not start with a column name.
 */
function wrapObject(obj: any): SqlElement[] {
  const registeredOperators = (LogicalOperator as any).Operators;
  const result: SqlElement[] = [];
  for (const n of Object.getOwnPropertyNames(obj)) {
    let fn: Function;
    const v = obj[n];
    if (['and', 'or'].includes(n.toLowerCase())) {
      fn = registeredOperators[n.toLowerCase()];
      if (!fn) throw new Error(`Unknown operator "${n}"`);
      result.push(Array.isArray(v) ? fn(...v) : fn(v));
      continue;
    }
    if (['exists', '!exists'].includes(n)) {
      fn = registeredOperators[n];
      const inst = fn(obj[n]);
      result.push(inst);
    } else {
      const m = n.match(COMPARE_LEFT_PATTERN);
      if (!m)
        throw new TypeError(`"${n}" is not a valid expression definition`);
      // A bare array value with no explicit operator (e.g. {status: [...]})
      // means "one of these values", not literal equality to an array.
      const opKey = m[2] || (Array.isArray(v) ? 'in' : 'eq');
      fn = registeredOperators[opKey];
      if (!fn) throw new Error(`Unknown operator "${opKey}"`);
      const inst = fn(m[1], v);
      result.push(inst);
    }
  }
  return result;
}

/**
 * Base of {@link And} and {@link Or}. Cannot be used on its own.
 *
 * @see {@link LogicalOperatorCtor} for the parameters.
 */
export const LogicalOperator = function (
  this: LogicalOperator,
  ...expressions: any[]
) {
  if (!(this instanceof LogicalOperator))
    return new LogicalOperator(...expressions);
  if (this.constructor === LogicalOperator) {
    throw new TypeError(
      'LogicalOperator is abstract and cannot be instantiated',
    );
  }
  Operator.call(this);
  this._items = [];
  this.add(...expressions);
} as LogicalOperatorCtor;

LogicalOperator.prototype = Object.create(Operator.prototype);
LogicalOperator.prototype.constructor = LogicalOperator;

Object.defineProperty(LogicalOperator.prototype, '_type', {
  get() {
    return SerializationType.LOGICAL_EXPRESSION;
  },
});

// Implements LogicalOperator.add; the docs are on the interface.
LogicalOperator.prototype.add = function (
  this: LogicalOperator,
  ...expressions: (LogicalOperator | any)[]
) {
  for (const item of expressions) {
    if (!item) continue;
    if (isLogicalOperator(item)) {
      this._items.push(item);
    } else if (isRaw(item) || isCompOperator(item) || isNot(item)) {
      this._items.push(item);
    } else if (isPlainObject(item)) {
      this.add(...wrapObject(item));
    } else throw new TypeError('Operator or Raw type required');
  }
  return this;
};

// Implements LogicalOperator._serialize: joins the items with `and`/`or`.
LogicalOperator.prototype._serialize = function (
  this: LogicalOperator,
  ctx: SerializeContext,
) {
  const arr: string[] = [];
  for (const t of this._items) {
    const s: string = ctx.anyToSQL(t);
    /* istanbul ignore else */
    if (s) arr.push(s);
  }
  return ctx.serialize(SerializationType.LOGICAL_EXPRESSION, arr, () => {
    const s = printArray(arr, ' ' + String(this._operatorType));
    return s.indexOf('\n') > 0 ? s.replace('\n', '\n\t') + '\b' : s;
  });
};
