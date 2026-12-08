import { DataType, SerializationType } from '../../enums.js';
import { SerializeContext } from '../../serialize-context.js';
import { BaseField } from './base-field.js';

// No space is allowed between the schema/table prefix and the field name,
// and the alias segment's leading whitespace is mandatory (not `*`), so
// the engine can't backtrack over the ambiguous split points a run of
// plain word characters (or spaces) would otherwise create between the
// adjacent groups - that ambiguity is what made the previous version of
// this regex vulnerable to polynomial-time backtracking (ReDoS) on
// adversarial input.
const TABLE_COLUMN_PATTERN =
  /^ *((?:[a-zA-Z_][\w$_]*\.){0,2})([0-9a-zA-Z_][\w$_]*|\*)(?: +(?:as +)?([a-zA-Z_][\w$_]*))? *$/;

// Implementation class behind the exported `Field`; the docs are on `export interface Field`.
class FieldClass extends BaseField {
  /** @internal */
  _alias?: string;

  get _type(): SerializationType {
    return SerializationType.FIELD_NAME;
  }

  /** Writes the column and its alias. Called by `generate()`. */
  _serialize(ctx: SerializeContext): string {
    const o = {
      schema: this._schema,
      table: this._table,
      field: this._field,
      alias: this._alias,
      isReservedWord: !!(this._field && ctx.isReservedWord(this._field)),
    };
    return ctx.serialize(this._type, o, () => {
      let out =
        (this._schema ? this._schema + '.' : '') +
        (this._table ? this._table + '.' : '') +
        this._field;
      if (!out.includes('.')) out = ctx.escapeReserved(out);
      return (
        out + (this._alias ? ' as ' + ctx.escapeReserved(this._alias) : '')
      );
    });
  }
}

/** Call and construct signatures of {@link Field}. */
export interface FieldCtor {
  /**
   * Creates a column reference.
   *
   * @param expression - The column, as a `[schema.][table.]field [[as] alias]` string. The field may be `*`; an alias is then ignored.
   * @param dataType - The data type of the column, if known.
   * @param isArray - Whether the column holds an array.
   * @throws TypeError If `expression` is not in the format above.
   */
  new (expression: string, dataType?: DataType, isArray?: boolean): Field;
  /**
   * Creates a column reference.
   *
   * @param args - `expression` is the column, as a `[schema.][table.]field [[as] alias]` string. The field may be `*`; an alias is then ignored. `dataType` and `isArray` are as in the other signature.
   * @throws TypeError If `expression` is not in the format above.
   */
  new (args: {
    expression: string;
    dataType?: DataType;
    isArray?: boolean;
  }): Field;
  /**
   * Creates a column reference.
   *
   * @param expression - The column, as a `[schema.][table.]field [[as] alias]` string. The field may be `*`; an alias is then ignored.
   * @param dataType - The data type of the column, if known.
   * @param isArray - Whether the column holds an array.
   * @throws TypeError If `expression` is not in the format above.
   */
  (expression: string, dataType?: DataType, isArray?: boolean): Field;
  /**
   * Creates a column reference.
   *
   * @param args - `expression` is the column, as a `[schema.][table.]field [[as] alias]` string. The field may be `*`; an alias is then ignored. `dataType` and `isArray` are as in the other signature.
   * @throws TypeError If `expression` is not in the format above.
   */
  (args: { expression: string; dataType?: DataType; isArray?: boolean }): Field;
  /** @internal */
  prototype: Field;
}

/**
 * Creates a column reference. Callable with or without `new`.
 *
 * @see {@link FieldCtor} for the parameters.
 */
export const Field = function (this: Field, arg0: any, arg1?: any, arg2?: any) {
  if (!(this instanceof Field)) return new Field(arg0, arg1, arg2);
  BaseField.call(this);
  let expression: string;
  if (typeof arg0 === 'object') {
    expression = arg0.expression;
    this._dataType = arg0.dataType;
    this._isArray = arg0.isArray;
  } else {
    expression = arg0;
    this._dataType = arg1;
    this._isArray = arg2;
  }
  const m = expression?.match(TABLE_COLUMN_PATTERN);
  if (!m)
    throw new TypeError(`"${expression}" does not match table column format`);
  this._field = m[2]?.trim();
  if (m[1]) {
    const a = m[1].split(/\./g);
    a.pop();
    this._table = a.pop()?.trim();
    this._schema = a.pop()?.trim();
  }
  this._alias = this._field !== '*' ? m[3]?.trim() : '';
} as FieldCtor;

Field.prototype = FieldClass.prototype;
Field.prototype.constructor = Field;

/**
 * A column reference, written as `[schema.][table.]field [as alias]`. A field
 * name that is a reserved word is double-quoted.
 *
 * The column strings that {@link Select} and {@link Select.addColumn} take are
 * turned into `Field` elements. Create one yourself with {@link Field}, with or
 * without `new`, to set a data type, or to use a column where a function such
 * as {@link Lower} or {@link Max} would otherwise take a string as a literal.
 *
 * @example
 * ```ts
 * Field('t.field1 f1', DataType.VARCHAR, false);
 * Field({ expression: 't.field1 f1', dataType: DataType.VARCHAR });
 *
 * Select('with').from('customers').generate().sql;
 * // select "with" from customers
 *
 * Select('schema1.table1.field1 f1').from('customers').generate().sql;
 * // select schema1.table1.field1 as f1 from customers
 * ```
 */
export interface Field extends FieldClass {}
