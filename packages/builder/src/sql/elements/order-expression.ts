import { SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import { OrderColumn } from './order-column.js';

// Implementation class behind the exported `OrderExpression`; the docs are on `export interface OrderExpression`.
class OrderExpressionClass extends SqlElement {
  /** @internal */
  _expression: any;
  /** @internal */
  declare _descending?: boolean;

  get _type(): SerializationType {
    return SerializationType.ORDER_EXPRESSION;
  }

  /** Writes the expression and `desc` when it sorts descending. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const o = {
      expression: ctx.anyToSQL(this._expression),
      descending: !!this._descending,
    };
    return ctx.serialize(
      this._type,
      o,
      () => o.expression + (o.descending ? ' desc' : ''),
    );
  }
}

const OrderExpressionImpl = function (
  this: OrderExpression,
  expression: string | SqlElement,
  descending: boolean,
) {
  SqlElement.call(this);
  this._expression = expression;
  this._descending = descending;
} as unknown as {
  new (expression: string | SqlElement, descending: boolean): OrderExpression;
  prototype: OrderExpression;
};

OrderExpressionImpl.prototype = OrderExpressionClass.prototype;
OrderExpressionImpl.prototype.constructor = OrderExpressionImpl;

/** Creates an `OrderExpression` around `expression`, sorting as `descending` says. */
function orderExpression(
  expression: string | SqlElement,
  descending: boolean,
): OrderColumn | OrderExpression {
  /* A plain string is a column, the same thing `Select.orderBy` makes of
     one, so it goes through `OrderColumn` rather than through a second
     parser - which also keeps a dialect's `ORDER_COLUMN` hook in play for
     it. The direction given here wins over any sign or suffix the string
     carries. */
  if (typeof expression === 'string') {
    const col = OrderColumn(expression);
    col._descending = descending;
    return col;
  }
  return new OrderExpressionImpl(expression, descending);
}

/** Call signature of {@link Asc}. */
export interface AscCtor {
  /**
   * Sorts by `expression`, ascending.
   *
   * @param expression - The expression to sort by: an SQL element such as {@link Case}, {@link Raw} or {@link Field}, or a column string in the {@link OrderColumn} format.
   * @returns An element for {@link Select.orderBy}.
   * @throws TypeError If `expression` is a string that is not in the `OrderColumn` format.
   */
  (expression: string | SqlElement): OrderColumn | OrderExpression;
}

/** Call signature of {@link Desc}. */
export interface DescCtor {
  /**
   * Sorts by `expression`, descending.
   *
   * @param expression - The expression to sort by: an SQL element such as {@link Case}, {@link Raw} or {@link Field}, or a column string in the {@link OrderColumn} format.
   * @returns An element for {@link Select.orderBy}.
   * @throws TypeError If `expression` is a string that is not in the `OrderColumn` format.
   */
  (expression: string | SqlElement): OrderColumn | OrderExpression;
}

/**
 * Sorts by an expression, ascending.
 *
 * @see {@link AscCtor} for the parameters.
 *
 * @example
 * ```ts
 * Select().from('customers').orderBy(Asc(Lower(Field('name'))));
 * // select * from customers order by lower(name)
 * ```
 */
export const Asc = ((expression: string | SqlElement) =>
  orderExpression(expression, false)) as AscCtor;

/**
 * Sorts by an expression, descending.
 *
 * @see {@link DescCtor} for the parameters.
 *
 * @example
 * ```ts
 * Select().from('customers').orderBy(Desc(Count()), 'name');
 * // select * from customers order by count(*) desc, name
 * ```
 */
export const Desc = ((expression: string | SqlElement) =>
  orderExpression(expression, true)) as DescCtor;

/**
 * An item of an `ORDER BY` clause that sorts by an expression rather than by
 * a column name, written as `expr [desc]`.
 *
 * {@link Select.orderBy} already accepts any SQL element, so an expression
 * can be sorted by without this element - but the direction has nowhere to
 * live there, since `desc` belongs to the clause and not to the expression.
 * {@link Asc} and {@link Desc} wrap an expression together with its
 * direction; given a column string they return an {@link OrderColumn}
 * instead, so there is one column parser and not two.
 *
 * @example
 * ```ts
 * const rank = Case().when(Eq('code', typed)).then(0).else(1);
 * Select().from('codings').orderBy(rank, Desc('updated_at'));
 * // select * from codings order by case when code = $1 then 0 else 1 end, updated_at desc
 * ```
 */
export interface OrderExpression extends OrderExpressionClass {}
