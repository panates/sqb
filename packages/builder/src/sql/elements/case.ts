import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { And } from '../operators/and.js';
import { LogicalOperator } from '../operators/logical-operator.js';
import { Operator } from '../operators/operator.js';
import { Raw } from './raw.js';

// Implementation class behind the exported `Case`; the docs are on `export interface Case`.
class CaseClass extends SqlElement {
  /** @internal */
  _expressions!: { condition: SqlElement; value: any }[];
  /** @internal */
  _elseValue: any;
  /** @internal */
  _condition?: LogicalOperator;
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.CASE_STATEMENT;
  }

  /**
   * Starts a `WHEN` branch. Complete it with {@link Case.then | then()}.
   * Calling `when()` again before `then()` replaces the pending condition.
   *
   * @param condition - One or more conditions, joined with `AND`.
   * @returns This expression, for chaining.
   *
   * @example
   * ```ts
   * Case().when(Gt('col1', 4), Lt('col1', 8)).then(1);
   * // case when col1 > 4 and col1 < 8 then 1 end
   * ```
   */
  when(...condition: (Operator | Raw)[]): this {
    if (condition.length) this._condition = new And(...condition);
    else this._condition = undefined;
    return this;
  }

  /**
   * Completes the branch started by the last {@link Case.when | when()} call.
   * Does nothing when no branch was started.
   *
   * @param value - The result of the branch.
   * @returns This expression, for chaining.
   */
  then(value: any): this {
    if (this._condition) {
      this._expressions.push({
        condition: this._condition,
        value,
      });
    }
    return this;
  }

  /**
   * Sets the `ELSE` value, the result when no branch matches.
   *
   * @param value - The default result.
   * @returns This expression, for chaining.
   */
  else(value: any): this {
    this._elseValue = value;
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

  /** Writes the expression, or nothing when no branch was added. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    if (!this._expressions.length) return '';
    const q = {
      expressions: [] as any,
      elseValue:
        this._elseValue !== undefined
          ? ctx.anyToSQL(this._elseValue)
          : undefined,
    };
    for (const x of this._expressions) {
      const o = {
        condition: x.condition._serialize(ctx),
        value: ctx.anyToSQL(x.value),
      };
      q.expressions.push(o);
    }

    return ctx.serialize(this._type, q, () => this.__defaultSerialize(ctx, q));
  }

  protected __defaultSerialize(ctx: SerializeContext, o: any): string {
    let out = 'case\n\t';
    for (const x of o.expressions) {
      out += 'when ' + x.condition + ' then ' + x.value + '\n';
    }
    if (o.elseValue !== undefined) out += 'else ' + o.elseValue + '\n';
    out += '\bend' + (this._alias ? ' ' + this._alias : '');
    return out;
  }
}

/** Call and construct signatures of {@link Case}. */
export interface CaseCtor {
  /**
   * Creates an empty `CASE` expression.
   */
  new (): Case;
  /**
   * Creates an empty `CASE` expression.
   */
  (): Case;
  /** @internal */
  prototype: Case;
}

/**
 * Creates a `CASE` expression. Callable with or without `new`.
 *
 * @see {@link CaseCtor} for the parameters.
 */
export const Case = function (this: Case) {
  if (!(this instanceof Case)) return new Case();
  SqlElement.call(this);
  this._expressions = [];
} as CaseCtor;

Case.prototype = CaseClass.prototype;
Case.prototype.constructor = Case;

/**
 * A `CASE` expression, written as
 * `case when <condition> then <value> ... [else <value>] end [alias]`.
 *
 * Add branches with {@link Case.when | when()} followed by
 * {@link Case.then | then()}, and the default with {@link Case.else | else()}.
 * A `Case` without a complete branch is left out of the SQL. Values are
 * written as literals, so wrap a column name in {@link Field}.
 *
 * Create one with {@link Case}, with or without `new`.
 *
 * @example
 * ```ts
 * Select(Case().when(Gt('age', 16)).then(1).else(0)).from('customers');
 * // select case when age > 16 then 1 else 0 end from customers
 *
 * Case().when(Gt('age', 18)).then('adult').else('minor').as('category');
 * // case when age > 18 then 'adult' else 'minor' end category
 * ```
 */
export interface Case extends CaseClass {}
