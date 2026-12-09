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
 * - `{ column: { op: value, ... } }`, with a plain object whose keys are all
 *   operator names of {@link OperatorsMap}, applies each operator to the
 *   column, for example `{ age: { gt: 18 } }` or
 *   `{ age: { '>': 18, '<': 65 } }`. Two or more operators are joined with
 *   `and` in parentheses. A plain object with no operator name among its keys
 *   is a value: `{ data: { a: 1 } }` is `data = '{"a":1}'`. An object that
 *   mixes operator names and other keys throws a `TypeError`; write
 *   `{ 'data =': value }` to compare with such an object. Only plain objects
 *   are read this way: a `Date`, a `Buffer`, an array or a SQL element is
 *   always a value.
 * - `{ and: [...] }` and `{ or: [...] }` add a nested group; the key is not
 *   case-sensitive. The value is one condition or an array of them.
 * - `{ exists: subQuery }`, and `{ '!exists': subQuery }` or
 *   `{ notExists: subQuery }`, add an {@link Exists} or {@link NotExists}
 *   check.
 * - `{ not: condition }` adds a {@link Not} of the condition: an operator, a
 *   `Raw`, a plain-object condition, or an array of them joined with `and`.
 *
 * `and`, `or`, `exists`, `!exists`, `notExists` and `not` are keys on their
 * own. After a column, as in `{ 'x not': 1 }`, they throw a `TypeError`.
 *
 * @example
 * ```ts
 * Select()
 *   .from('customers')
 *   .where({ 'age >': 18, or: [{ country: 'US' }, { country: 'CA' }] });
 * // select * from customers where age > 18 and (country = 'US' or country = 'CA')
 *
 * Select()
 *   .from('customers')
 *   .where({ age: { '>=': 18, '<': 65 }, not: { country: 'US' } });
 * // select * from customers where (age >= 18 and age < 65) and not (country = 'US')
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
   * @throws TypeError If an argument is not an operator, a `Raw` or a plain object, an object key does not start with a column name, a key names an operator that {@link OperatorsMap} does not have, an object value mixes operator names and other keys, or a key that stands on its own (`not`, `exists`, `notExists`, `!exists`, `and`, `or`) follows a column.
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

/* Keys used on their own, never after a column. */
const GROUP_KEYS = ['and', 'or'];
const STANDALONE_KEYS = ['exists', '!exists', 'notExists', 'not'];

/* Looks a name up in the operator table attached to `LogicalOperator` (see
   `op.ns.ts`). Own properties only, so `constructor` is not an operator. */
function getOperator(name: string): Function | undefined {
  const registeredOperators = (LogicalOperator as any).Operators;
  return Object.prototype.hasOwnProperty.call(registeredOperators, name)
    ? registeredOperators[name]
    : undefined;
}

/*
 * Expands a plain object condition (e.g. `{ 'age >': 18 }`) into one
 * operator instance per own-property. Throws TypeError if a key names an
 * unknown operator or does not start with a column name.
 */
function wrapObject(obj: any): SqlElement[] {
  const result: SqlElement[] = [];
  for (const n of Object.getOwnPropertyNames(obj)) {
    const v = obj[n];
    if (GROUP_KEYS.includes(n.toLowerCase())) {
      const fn = getOperator(n.toLowerCase())!;
      result.push(Array.isArray(v) ? fn(...v) : fn(v));
      continue;
    }
    if (STANDALONE_KEYS.includes(n)) {
      result.push(n === 'not' ? wrapNot(v) : getOperator(n)!(v));
      continue;
    }
    const m = n.match(COMPARE_LEFT_PATTERN);
    if (!m) throw new TypeError(`"${n}" is not a valid expression definition`);
    const opKey = m[2];
    if (
      opKey &&
      (STANDALONE_KEYS.includes(opKey) ||
        GROUP_KEYS.includes(opKey.toLowerCase()))
    ) {
      throw new TypeError(
        `"${opKey}" takes no column, so "${n}" is not valid. ` +
          `Use it as a key on its own, as in { ${opKey}: ... }`,
      );
    }
    // A plain object value with no explicit operator whose keys are all
    // operator names (e.g. {age: {gt: 18}}) holds operators for this column.
    // With no operator name among its keys it is a value, compared with `=`
    // as JSON text, as before.
    if (!opKey && isPlainObject(v) && isOperatorObject(m[1], v)) {
      result.push(wrapColumnOperators(m[1], v));
      continue;
    }
    // A bare array value with no explicit operator (e.g. {status: [...]})
    // means "one of these values", not literal equality to an array.
    const name = opKey || (Array.isArray(v) ? 'in' : 'eq');
    const fn = getOperator(name);
    if (!fn) throw new TypeError(`Unknown operator "${name}"`);
    result.push(fn(m[1], v));
  }
  return result;
}

/* `{ not: condition }`: the condition is an operator, a Raw, a plain-object
   condition or an array of them, and several are joined with `and`. */
function wrapNot(v: any): SqlElement {
  const not = getOperator('not')!;
  if (isLogicalOperator(v) || isCompOperator(v) || isNot(v) || isRaw(v))
    return not(v);
  if (isPlainObject(v) || Array.isArray(v)) {
    const and = getOperator('and')!;
    return not(Array.isArray(v) ? and(...v) : and(v));
  }
  throw new TypeError(
    '"not" needs an operator, a Raw or a plain-object condition',
  );
}

/* Tells whether every key of `obj` is an operator name. Throws TypeError
   when only some are, since the meaning is then unclear. An empty object is
   a value. */
function isOperatorObject(column: string, obj: any): boolean {
  const keys = Object.getOwnPropertyNames(obj);
  const ops = keys.filter(k => getOperator(k));
  if (!ops.length) return false;
  if (ops.length === keys.length) return true;
  throw new TypeError(
    `The object value of "${column}" mixes operator names (${ops.join(', ')}) ` +
      `with other keys. Use only operator names, as in { ${column}: { '>': 1 } }, ` +
      `or compare with the object as a value, as in { '${column} =': value }`,
  );
}

/* `{ column: { gt: 18, lt: 65 } }`: one operator per key, applied to the
   column and joined with `and`. */
function wrapColumnOperators(column: string, ops: any): SqlElement {
  const items: SqlElement[] = [];
  for (const k of Object.getOwnPropertyNames(ops)) {
    if (STANDALONE_KEYS.includes(k) || GROUP_KEYS.includes(k.toLowerCase())) {
      throw new TypeError(
        `"${k}" cannot be used in the operator object of "${column}"`,
      );
    }
    const fn = getOperator(k)!;
    items.push(fn(column, ops[k]));
  }
  return items.length === 1 ? items[0] : getOperator('and')!(...items);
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
