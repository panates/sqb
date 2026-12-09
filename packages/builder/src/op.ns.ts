import { LogicalOperator } from './sql/index.js';
import { And } from './sql/operators/and.js';
import { Between } from './sql/operators/between.js';
import { Eq } from './sql/operators/eq.js';
import { Exists } from './sql/operators/exists.js';
import { Gt } from './sql/operators/gt.js';
import { Gte } from './sql/operators/gte.js';
import { ILike } from './sql/operators/i-like.js';
import { In } from './sql/operators/in.js';
import { Is } from './sql/operators/is.js';
import { IsNot } from './sql/operators/is-not.js';
import { Like } from './sql/operators/like.js';
import { Lt } from './sql/operators/lt.js';
import { Lte } from './sql/operators/lte.js';
import { Match } from './sql/operators/match.js';
import { Ne } from './sql/operators/ne.js';
import { Not } from './sql/operators/not.js';
import { NotBetween } from './sql/operators/not-between.js';
import { NotExists } from './sql/operators/not-exists.js';
import { NotILike } from './sql/operators/not-i-like.js';
import { NotIn } from './sql/operators/not-in.js';
import { NotLike } from './sql/operators/not-like.js';
import { Or } from './sql/operators/or.js';

/**
 * The operator names of plain-object conditions, and the operator each one
 * creates. In a condition key, the name follows the column, as in
 * `{ 'age >': 18 }` or `{ 'status !in': ['a', 'b'] }`, or it is a key of an
 * operator object after a column, as in `{ age: { '>': 18, '<': 65 } }`
 * (every key of such an object must be an operator name; an object with no
 * operator name is compared as a value). A key with only a column creates
 * {@link Eq}, or {@link In} when the value is an array. `and`, `or`, `exists`, `!exists`, `notExists` and `not` are keys
 * on their own, never after a column. See {@link LogicalOperator} for the
 * object form.
 *
 * @example
 * ```ts
 * Select().from('customers').where({ 'age >=': 18, 'name like': 'J%' });
 * // select * from customers where age >= 18 and name like 'J%'
 *
 * Select().from('customers').where({ age: { gte: 18, lt: 65 } });
 * // select * from customers where (age >= 18 and age < 65)
 * ```
 */
export interface OperatorsMap {
  /** `{ and: [...] }`: a nested {@link And} group. Used as a key on its own, not after a column. */
  and: typeof And;
  /** `{ or: [...] }`: a nested {@link Or} group. Used as a key on its own, not after a column. */
  or: typeof Or;
  /** {@link Eq}: `=`. */
  eq: typeof Eq;
  /** {@link Eq}: `=`. */
  '=': typeof Eq;
  /** {@link Ne}: `!=`. */
  ne: typeof Ne;
  /** {@link Ne}: `!=`. */
  '!=': typeof Ne;
  /** {@link Gt}: `>`. */
  gt: typeof Gt;
  /** {@link Gt}: `>`. */
  '>': typeof Gt;
  /** {@link Gte}: `>=`. */
  gte: typeof Gte;
  /** {@link Gte}: `>=`. */
  '>=': typeof Gte;
  /** {@link Lt}: `<`. */
  lt: typeof Lt;
  /** {@link Lt}: `<`. */
  '<': typeof Lt;
  /** {@link Lte}: `<=`. */
  lte: typeof Lte;
  /** {@link Lte}: `<=`. */
  '<=': typeof Lte;
  /** {@link Between}, with a `[low, high]` value. */
  between: typeof Between;
  /** {@link Between}, with a `[low, high]` value. */
  btw: typeof Between;
  /** {@link NotBetween}, with a `[low, high]` value. */
  notBetween: typeof NotBetween;
  /** {@link NotBetween}, with a `[low, high]` value. */
  nbtw: typeof NotBetween;
  /** {@link NotBetween}, with a `[low, high]` value. */
  '!between': typeof NotBetween;
  /** {@link NotBetween}, with a `[low, high]` value. */
  '!btw': typeof NotBetween;
  /** {@link In}, with an array value. */
  in: typeof In;
  /** {@link NotIn}, with an array value. */
  notIn: typeof NotIn;
  /** {@link NotIn}, with an array value. */
  nin: typeof NotIn;
  /** {@link NotIn}, with an array value. */
  '!in': typeof NotIn;
  /** {@link Like}. */
  like: typeof Like;
  /** `{ not: condition }`: a {@link Not} of the condition. Used as a key on its own, not after a column. */
  not: typeof Not;
  /** {@link NotLike}. */
  notLike: typeof NotLike;
  /** {@link NotLike}. */
  nlike: typeof NotLike;
  /** {@link NotLike}. */
  '!like': typeof NotLike;
  /** {@link ILike}. */
  ilike: typeof ILike;
  /** {@link NotILike}. */
  notILike: typeof NotILike;
  /** {@link NotILike}. */
  nilike: typeof NotILike;
  /** {@link NotILike}. */
  '!ilike': typeof NotILike;
  /** {@link Is}. */
  is: typeof Is;
  /** {@link IsNot}. */
  isNot: typeof IsNot;
  /** {@link IsNot}. */
  '!is': typeof IsNot;
  /** `{ exists: subQuery }`: an {@link Exists} check. Used as a key on its own, not after a column. */
  exists: typeof Exists;
  /** `{ notExists: subQuery }`: a {@link NotExists} check. Used as a key on its own, not after a column. */
  notExists: typeof NotExists;
  /** `{ '!exists': subQuery }`: a {@link NotExists} check. Used as a key on its own, not after a column. */
  '!exists': typeof NotExists;
  /** {@link Match}. */
  match: typeof Match;
}

/**
 * The operators of plain-object conditions, keyed by name; see
 * {@link OperatorsMap}.
 */
const Operators: OperatorsMap = {
  and: And,
  or: Or,
  eq: Eq,
  '=': Eq,
  ne: Ne,
  '!=': Ne,
  gt: Gt,
  '>': Gt,
  gte: Gte,
  '>=': Gte,
  lt: Lt,
  '<': Lt,
  lte: Lte,
  '<=': Lte,
  between: Between,
  btw: Between,
  notBetween: NotBetween,
  nbtw: NotBetween,
  '!between': NotBetween,
  '!btw': NotBetween,
  in: In,
  notIn: NotIn,
  nin: NotIn,
  '!in': NotIn,
  like: Like,
  not: Not,
  notLike: NotLike,
  nlike: NotLike,
  '!like': NotLike,
  ilike: ILike,
  notILike: NotILike,
  nilike: NotILike,
  '!ilike': NotILike,
  is: Is,
  isNot: IsNot,
  '!is': IsNot,
  exists: Exists,
  notExists: NotExists,
  '!exists': NotExists,
  match: Match,
};

// Attached onto LogicalOperator itself (rather than imported directly)
// because logical-operator.ts can't import this module without creating a
// circular import - LogicalOperator's own object-condition parsing reads it
// back off `(LogicalOperator as any).Operators` at call time instead.
(LogicalOperator as any).Operators = Operators;

export { Operators };
