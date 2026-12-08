import { DataType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';

/**
 * Base of the column references: {@link Field}, {@link GroupColumn},
 * {@link OrderColumn} and {@link ReturningColumn}.
 */
export interface BaseField extends SqlElement {
  /** @internal */
  _dataType?: DataType;
  /** @internal */
  _isArray?: boolean;
  /** @internal */
  _isDataSet?: boolean;
  /** @internal */
  _field: string;
  /** @internal */
  _schema?: string;
  /** @internal */
  _table?: string;
  /** @internal */
  _descending?: boolean;
}

/** Call and construct signatures of {@link BaseField}. */
export interface BaseFieldCtor {
  /**
   * Base constructor that the column references call. Use {@link Field},
   * {@link GroupColumn}, {@link OrderColumn} or {@link ReturningColumn}
   * instead.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  new (): BaseField;
  /**
   * Base constructor that the column references call. Use {@link Field},
   * {@link GroupColumn}, {@link OrderColumn} or {@link ReturningColumn}
   * instead.
   *
   * @throws TypeError If called directly rather than through a subclass.
   */
  (): BaseField;
  /** @internal */
  prototype: BaseField;
}

/**
 * Base of the column references. Cannot be used on its own.
 *
 * @see {@link BaseFieldCtor} for the signatures.
 */
export const BaseField = function (this: BaseField) {
  if (!(this instanceof BaseField)) return new BaseField();
  if (this.constructor === BaseField) {
    throw new TypeError('BaseField is abstract and cannot be instantiated');
  }
  SqlElement.call(this);
  this._field = '';
} as BaseFieldCtor;

BaseField.prototype = Object.create(SqlElement.prototype);
BaseField.prototype.constructor = BaseField;
