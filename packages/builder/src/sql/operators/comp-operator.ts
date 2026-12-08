import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { isFieldName, isParam, isSqlElement } from '../../type-guards.js';
import { Operator } from './operator.js';

const EXPRESSION_PATTERN = /^([\w\\.$]+)(\[])?/;

// Implementation class behind the exported `CompOperator`; the docs are on `export interface CompOperator`.
class CompOperatorClass extends Operator {
  /** @internal */
  _left!: SqlElement | string;
  /** @internal */
  _right?: any | SqlElement;
  /** @internal */
  _symbol?: string;
  /** @internal */
  _isArray?: boolean;

  get _type(): SerializationType {
    return SerializationType.COMPARISON_EXPRESSION;
  }

  /**
   * Writes the comparison as `<left> <symbol> <right>`. `Between`, `In` and
   * `Exists` write their own shape. Called by `generate()`; you do not call it
   * yourself.
   */
  _serialize(ctx: SerializeContext): string {
    const left = this.__serializeItem(ctx, this._left);
    if (this._isArray) left.isArray = true;
    const right = this.__serializeItem(ctx, this._right, left);
    const o: any = {
      operatorType: this._operatorType,
      symbol: this._symbol,
      left,
      right,
      orgLeft: this._left,
      orgRight: this._right,
    };
    return this.__serialize(ctx, o);
  }

  /**
   * Converts one operand (`_left` or `_right`) into its serialized form
   * plus metadata (`expression`, and for the right-hand operand,
   * `dataType`/`isArray`/`value`). When `ctx.strictParams` is set, a
   * non-`SqlElement` right-hand operand is rewritten into a generated
   * {@link Param} (named `P_1`, `P_2`, ...) instead of being inlined.
   *
   * @param x - The operand to serialize.
   * @param left - The already-serialized left operand, when serializing the right one (its presence is what marks `x` as the right-hand side).
   * @internal
   */
  __serializeItem(
    ctx: SerializeContext,
    x: string | SqlElement,
    left?: any,
  ): any {
    const isRight = !!left;
    if (ctx.strictParams && !isSqlElement(x) && isRight) {
      x = ctx.toStrictParam(x, {
        dataType: left?.dataType,
        isArray: left?.isArray,
      });
    }

    if (isSqlElement(x)) {
      /* Mark the right-hand operand while it serializes, so a dialect's
         parameter hook can tell "compared against" from "is a value" - see
         {@link SerializeContext.inComparisonOperand}. Restored rather than
         cleared, so a nested query inside the operand does not leak it. */
      const outer = ctx.inComparisonOperand;
      ctx.inComparisonOperand = isRight;
      let expression: string;
      try {
        expression = ctx.anyToSQL(x);
      } finally {
        ctx.inComparisonOperand = outer;
      }
      const result: any = {
        expression,
      };
      if (isFieldName(x)) {
        result.dataType = x._dataType;
        result.isArray = x._isArray;
      }
      if (isParam(x)) {
        let value = ctx.params ? ctx.params[x._name] : undefined;
        if (x._isArray && value != null && !Array.isArray(value))
          value = [value];
        result.value = value;
        result.isArray = x._isArray || Array.isArray(value);
        result.isParam = ctx.params?.[x._name] != undefined;
      }
      return result;
    }
    // noinspection SuspiciousTypeOfGuard
    const result: any = {
      expression: isRight || typeof x !== 'string' ? ctx.anyToSQL(x) : x,
    };
    // noinspection SuspiciousTypeOfGuard
    if (isRight || typeof x !== 'string') result.isArray = Array.isArray(x);
    return result;
  }

  /**
   * Routes the serialized operand data through `ctx.serialize(...)` so dialects/hooks can override this comparison's output.
   * @internal
   */
  __serialize(ctx: SerializeContext, o: any): string {
    return ctx.serialize(this._type, o, (_ctx: SerializeContext, _o) =>
      this.__defaultSerialize(_ctx, _o),
    );
  }

  /**
   * Default fallback: `<left.expression> <symbol> <right.expression>`.
   * @internal
   */
  __defaultSerialize(ctx: SerializeContext, o: any): string {
    return o.left.expression + ' ' + o.symbol + ' ' + o.right.expression;
  }
}

/** Call and construct signatures of {@link CompOperator}. */
export interface CompOperatorCtor {
  /**
   * Base constructor that comparison operators call. Use a concrete operator
   * such as {@link Eq} instead.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The right operand: a value or a {@link SqlElement}. Its meaning depends on the operator.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  new (left: string | SqlElement, right?: any): CompOperator;
  /**
   * Base constructor that comparison operators call. Use a concrete operator
   * such as {@link Eq} instead.
   *
   * @param left - The left operand: a column name, optionally followed by `[]` to mark an array column, or a {@link SqlElement}.
   * @param right - The right operand: a value or a {@link SqlElement}. Its meaning depends on the operator.
   * @throws TypeError If `left` is a string that does not start with a column name.
   */
  (left: string | SqlElement, right?: any): CompOperator;
  /** @internal */
  prototype: CompOperator;
}

/**
 * Base of the two-operand comparison operators.
 *
 * @see {@link CompOperatorCtor} for the signatures.
 */
export const CompOperator = function (
  this: CompOperator,
  left: string | SqlElement,
  right?: any,
) {
  if (!(this instanceof CompOperator)) return new CompOperator(left, right);
  Operator.call(this);
  if (typeof left === 'string') {
    const m = left.match(EXPRESSION_PATTERN);
    if (!m)
      throw new TypeError(`"${left}" is not a valid expression definition`);
    this._left = m[1];
    this._isArray = !!m[2];
  } else this._left = left;
  this._right = right;
} as CompOperatorCtor;

CompOperator.prototype = CompOperatorClass.prototype;
CompOperator.prototype.constructor = CompOperator;

/**
 * Base of the two-operand comparison operators: {@link Eq}, {@link Ne},
 * {@link Gt}, {@link Gte}, {@link Lt}, {@link Lte}, {@link Between},
 * {@link In}, {@link Like}, {@link ILike}, {@link Is}, {@link Exists},
 * {@link Match} and their negated forms.
 *
 * A comparison is written as `<left> <symbol> <right>`. With
 * `generate({ strictParams: true })` a plain right-hand value becomes a
 * generated bind parameter (`P_1`, `P_2`, ...) instead of a literal.
 * Serializer extensions see every comparison as
 * {@link SerializationType.COMPARISON_EXPRESSION}.
 */
export interface CompOperator extends CompOperatorClass {}
