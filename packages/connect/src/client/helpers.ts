import { camelCase, pascalCase } from 'putil-varhelpers';
import type { Maybe } from 'ts-gems';
import type { Adapter } from './adapter.js';
import { FieldInfoMap } from './field-info-map.js';
import type {
  ArrayRow,
  ArrayRowset,
  FieldInfo,
  FieldNaming,
  ObjectRow,
  ObjectRowset,
  QueryRequest,
  ValueTransformFunction,
} from './types.js';

/**
 * Applies a {@link FieldNaming} strategy to a single field name - a
 * built-in case transform, a custom mapping function, or (for
 * `'original'`/omitted) no change.
 */
export function applyNamingStrategy(
  value: string,
  namingStrategy?: FieldNaming,
): Maybe<string> {
  if (typeof namingStrategy === 'string' && namingStrategy !== 'original') {
    switch (namingStrategy.toLowerCase()) {
      case 'lowercase':
        return value.toLowerCase();
      case 'uppercase':
        return value.toUpperCase();
      case 'camelcase':
        if (!value.match(/[a-z]/)) return camelCase(value.toLowerCase());
        value = camelCase(value);
        return value[0].toLowerCase() + value.substring(1);
      case 'pascalcase':
        if (!value.match(/[a-z]/)) return pascalCase(value.toLowerCase());
        return pascalCase(value);
      default:
        break;
    }
  } else if (typeof namingStrategy === 'function') return namingStrategy(value);
  return value;
}

/**
 * The column position of a field in the driver's array rows, when it differs
 * from `FieldInfo.index` because the naming strategy dropped an earlier field.
 */
const sourceIndexes = new WeakMap<FieldInfo, number>();
/** Field maps the naming strategy dropped a field from. */
const mapsWithDroppedFields = new WeakSet<FieldInfoMap>();

/**
 * Converts a driver's raw {@link Adapter.Field} list into a
 * {@link FieldInfoMap}, applying the given naming strategy to each field
 * name. A field the strategy maps to a falsy name is dropped, and the
 * fields after it move up, so `FieldInfo.index` is the position in the
 * normalized rows.
 */
export function wrapAdapterFields(
  oldFields: Adapter.Field[],
  fieldNaming?: FieldNaming,
): FieldInfoMap {
  const result = new FieldInfoMap();
  oldFields.forEach((f, i) => {
    const name = applyNamingStrategy(f.fieldName, fieldNaming);
    if (!name) {
      mapsWithDroppedFields.add(result);
      return;
    }
    const field = { ...f, name, index: result.values().length } as FieldInfo;
    result.add(field);
    if (field.index !== i) sourceIndexes.set(field, i);
  });
  return result;
}

/** The position of `f`'s value in a driver's array row. */
function sourceIndex(f: FieldInfo): number {
  return sourceIndexes.get(f) ?? f.index;
}

/**
 * Converts a driver's raw result rows into object rows (`{ field: value }`),
 * converting from array rows if that's what the driver returned, applying
 * `transform`/`ignoreNulls` along the way.
 */
export function normalizeRowsToObjectRows(
  fields: FieldInfoMap,
  rowType: 'array' | 'object',
  oldRows: ObjectRowset | ArrayRowset,
  options?: Pick<QueryRequest, 'ignoreNulls' | 'transform'>,
): Record<string, any>[] {
  return normalizeRows(fields, rowType, oldRows, {
    ...options,
    objectRows: true,
  }) as Record<string, any>[];
}

/**
 * Converts a driver's raw result rows into array rows (values in column
 * order), converting from object rows if that's what the driver returned,
 * applying `transform` along the way.
 */
export function normalizeRowsToArrayRows(
  fields: FieldInfoMap,
  rowType: 'array' | 'object',
  oldRows: ObjectRowset | ArrayRowset,
  options?: Pick<QueryRequest, 'ignoreNulls' | 'transform'>,
): any[][] {
  return normalizeRows(fields, rowType, oldRows, {
    ...options,
    objectRows: false,
  }) as any[][];
}

/** Shared implementation behind {@link normalizeRowsToObjectRows}/{@link normalizeRowsToArrayRows}. */
function normalizeRows(
  fields: FieldInfoMap,
  rowType: 'array' | 'object',
  oldRows: ObjectRowset | ArrayRowset,
  options: Pick<QueryRequest, 'objectRows' | 'ignoreNulls' | 'transform'>,
): Record<string, any>[] | any[][] {
  const ignoreNulls = options.ignoreNulls && options.objectRows;
  const transform = options.transform;
  const coerceValue: ValueTransformFunction = (v: any, f?: FieldInfo): any => {
    if (v === undefined) return;
    if (transform) v = transform(v, f);
    if (v === null && ignoreNulls) return;
    return v;
  };

  if (options.objectRows) {
    if (rowType === 'array') {
      return (oldRows as ArrayRowset).map((row: ArrayRow) => {
        const r = {};
        for (const f of fields.values()) {
          const v = coerceValue(row[sourceIndex(f)], f);
          if (v !== undefined) r[f.name] = v;
        }
        return r;
      }) as ObjectRowset;
    }

    let hasFieldNaming = mapsWithDroppedFields.has(fields);
    for (const f of fields.values()) {
      if (f.name !== f.fieldName) {
        hasFieldNaming = true;
        break;
      }
    }

    if (hasFieldNaming || transform) {
      return (oldRows as ObjectRowset).map((row: ObjectRow) => {
        const r = {};
        for (const f of fields.values()) {
          const v = coerceValue(row[f.fieldName], f);
          if (v !== undefined) r[f.name] = v;
        }
        return r;
      }) as ObjectRowset;
    }

    if (ignoreNulls) {
      oldRows.forEach(row => {
        for (const [k, v] of Object.entries(row)) {
          if (v === null) delete row[k];
        }
      });
    }

    return oldRows;
  }

  if (rowType === 'array') {
    // A field was dropped: build new rows without its column
    if (mapsWithDroppedFields.has(fields)) {
      const fieldList = fields.values();
      return (oldRows as ArrayRowset).map((row: ArrayRow) =>
        fieldList.map(f => coerceValue(row[sourceIndex(f)], f)),
      );
    }
    (oldRows as ArrayRowset).forEach((row: ArrayRow) => {
      for (const [i, v] of row.entries()) {
        row[i] = coerceValue(v, fields.get(i));
      }
    });
    return oldRows;
  }

  return (oldRows as ObjectRowset).map((row: ObjectRow) => {
    const r = [] as ArrayRow;
    for (const f of fields.values()) {
      r[f.index] = coerceValue(row[f.fieldName], f);
    }
    return r;
  }) as ArrayRowset;
}

/** Invokes a query's `'fetch'` event listeners for each row already fetched (used for both non-cursor result rows and cursor-fetched batches). */
export function callFetchHooks(
  rows: ObjectRowset | ArrayRowset,
  request: QueryRequest,
): void {
  const fetchHooks = request.fetchHooks;
  if (!fetchHooks) return;
  for (const row of rows) {
    for (const fn of fetchHooks) {
      fn(row, request);
    }
  }
}
