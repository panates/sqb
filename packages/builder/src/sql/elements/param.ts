import { DataType, SerializationType } from '../../enums.js';
import { SqlElement } from '../../serializable.js';
import { SerializeContext } from '../../serialize-context.js';
import type { ParamOptions } from '../../types.js';

// Implementation class behind the exported `Param`; the docs are on `export interface Param`.
class ParamClass extends SqlElement {
  /** @internal */
  _name!: string;
  /** @internal */
  _dataType?: DataType;
  /** @internal */
  _isArray?: boolean;

  get _type(): SerializationType {
    return SerializationType.EXTERNAL_PARAMETER;
  }

  /**
   * Reads the value from `ctx.params`, records it and its type in
   * `ctx.preparedParams` and `ctx.paramOptions`, and writes `:name`.
   * Called by `generate()`.
   */
  _serialize(ctx: SerializeContext): string {
    const o = {
      name: this._name,
      dataType: this._dataType,
      isArray: this._isArray,
    };
    return ctx.serialize(this._type, o, () => this.__defaultSerialize(ctx, o));
  }

  protected __defaultSerialize(
    ctx: SerializeContext,
    o: {
      name: string;
      dataType?: DataType;
      isArray?: boolean;
    },
  ): string {
    let prmValue = (ctx.params && ctx.params[o.name]) ?? null;
    /* A Temporal object means nothing to a driver, so it is bound as the text
       its type stands for. A dialect that needs an explicit constructor around
       the placeholder overrides EXTERNAL_PARAMETER and does this itself. */
    const temporalTag = ctx.temporalTag(prmValue);
    if (temporalTag) prmValue = ctx.temporalToText(prmValue, temporalTag);
    if (prmValue != null && o.isArray && !Array.isArray(prmValue))
      prmValue = [prmValue];
    ctx.preparedParams = ctx.preparedParams || {};
    if (Array.isArray(ctx.preparedParams)) ctx.preparedParams.push(prmValue);
    else ctx.preparedParams[o.name] = prmValue;

    const paramOps: ParamOptions = {
      dataType: this._dataType,
      isArray: this._isArray,
    };
    ctx.paramOptions =
      ctx.paramOptions || (Array.isArray(ctx.preparedParams) ? [] : {});
    if (Array.isArray(ctx.paramOptions)) ctx.paramOptions.push(paramOps);
    else ctx.paramOptions[o.name] = paramOps;
    return ':' + o.name;
  }
}

/** Call and construct signatures of {@link Param}. */
export interface ParamCtor {
  /**
   * Creates a bind parameter.
   *
   * @param arg - The parameter name, or a {@link Param.Args} object.
   */
  new (arg: string | Param.Args): Param;
  /**
   * Creates a bind parameter.
   *
   * @param name - The parameter name.
   * @param dataType - The data type, passed on to the driver in `GenerateResult.paramOptions`.
   * @param isArray - Whether the value is an array. A single value is then wrapped in an array.
   */
  new (name: string, dataType?: DataType, isArray?: boolean): Param;
  /**
   * Creates a bind parameter.
   *
   * @param arg - The parameter name, or a {@link Param.Args} object.
   */
  (arg: string | Param.Args): Param;
  /**
   * Creates a bind parameter.
   *
   * @param name - The parameter name.
   * @param dataType - The data type, passed on to the driver in `GenerateResult.paramOptions`.
   * @param isArray - Whether the value is an array. A single value is then wrapped in an array.
   */
  (name: string, dataType?: DataType, isArray?: boolean): Param;
  /** @internal */
  prototype: Param;
}

/**
 * Creates a named bind parameter. Callable with or without `new`.
 *
 * @see {@link ParamCtor} for the parameters.
 */
export const Param = function (this: Param, ...varArgs: any[]) {
  let args: Param.Args;
  if (varArgs.length === 1 && typeof varArgs[0] === 'object') {
    args = varArgs[0];
  } else {
    args = {
      name: varArgs[0],
    };
    if (varArgs.length > 1) args.dataType = varArgs[1];
    if (varArgs.length > 2) args.isArray = varArgs[2];
  }
  if (!(this instanceof Param)) return new Param(args);
  SqlElement.call(this);
  this._name = args.name;
  this._dataType = args.dataType;
  this._isArray = args.isArray;
} as ParamCtor;

Param.prototype = ParamClass.prototype;
Param.prototype.constructor = Param;

/**
 * A named bind parameter, written as `:name`.
 *
 * At `generate()` time the value is read from `generate({ params })` and from
 * {@link Query.values}, and returned in `GenerateResult.params` together with
 * its data type in `GenerateResult.paramOptions`. A missing value is bound as
 * `null`. A dialect may write the placeholder in its own form, such as `$1`.
 *
 * Create one with {@link Param}, with or without `new`.
 *
 * @example
 * ```ts
 * Param('id');
 * Param('id', DataType.INTEGER, false);
 * Param({ name: 'id', dataType: DataType.INTEGER });
 *
 * const result = Select()
 *   .from('customers')
 *   .where(Eq('id', Param('id')))
 *   .generate({ params: { id: 1 } });
 * result.sql; // select * from customers where id = :id
 * result.params; // { id: 1 }
 * ```
 */
export interface Param extends ParamClass {}

export namespace Param {
  /** Structured form of the arguments accepted by the {@link Param} factory. */
  export interface Args {
    /** The parameter name (referenced as `:name` in generated SQL and as the key into `GenerateOptions.params`). */
    name: string;
    /** The parameter's portable data type, if known. */
    dataType?: DataType;
    /** Whether the bound value is (or should be treated as) an array. */
    isArray?: boolean;
  }
}
