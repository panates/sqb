import { DataType, dateToText } from '@sqb/builder';
import { parseDateText } from '@sqb/connect';
import type { NativeColumnInfo } from './drivers/types.js';

/**
 * Maps a SQLite declared column type to a `{ dataType, jsType }` pair using
 * SQLite's type affinity rules (https://www.sqlite.org/datatype3.html).
 */
export function mapDeclaredType(declaredType: string | null): {
  dataType: string;
  jsType: string;
} {
  if (!declaredType) return { dataType: 'UNKNOWN', jsType: 'any' };
  const t = declaredType.toUpperCase();
  /*
   * SQLite has no date type of its own - a date column is declared as one of
   * these and the value is stored as text (or as a number, which carries no
   * hint of whether it is a unix epoch or a julian day, so those are left
   * alone). Reported as a `Date` here, and read as one in
   * {@link readDateColumns}, so this driver answers like every other.
   */
  if (t.includes('TIMESTAMPTZ') || t.includes('WITH TIME ZONE'))
    return { dataType: DataType.TIMESTAMPTZ, jsType: 'Date' };
  if (t.includes('TIMESTAMP') || t.includes('DATETIME'))
    return { dataType: DataType.TIMESTAMP, jsType: 'Date' };
  if (t.includes('DATE')) return { dataType: DataType.DATE, jsType: 'Date' };
  if (t.includes('INT')) return { dataType: t, jsType: 'number' };
  if (t.includes('CHAR') || t.includes('CLOB') || t.includes('TEXT'))
    return { dataType: t, jsType: 'string' };
  if (t.includes('BLOB')) return { dataType: t, jsType: 'Buffer' };
  if (t.includes('REAL') || t.includes('FLOA') || t.includes('DOUB'))
    return { dataType: t, jsType: 'number' };
  return { dataType: t, jsType: 'number' };
}

/** The names of the columns {@link mapDeclaredType} reports as a `Date`. */
export function dateColumnNames(columns: NativeColumnInfo[]): string[] {
  return columns
    .filter(c => mapDeclaredType(c.declaredType).jsType === 'Date')
    .map(c => c.name);
}

/**
 * Reads the given columns of one object row as `Date`s, in place.
 *
 * Only text is converted, by the core's one rule (`parseDateText` in
 * `@sqb/connect`); a number is left alone, because SQLite does not say whether
 * it means a unix epoch or a julian day, and text that is not a date/time
 * string is left as it came rather than turned into an `Invalid Date`.
 */
export function readDateColumns(
  row: Record<string, any>,
  dateColumns: string[],
): void {
  for (const name of dateColumns) {
    const v = row[name];
    if (typeof v !== 'string') continue;
    const d = parseDateText(v);
    if (d) row[name] = d;
  }
}

/**
 * Writes a bound `Date` as the text the literal would have carried, since
 * neither `node:sqlite` nor `bun:sqlite` binds a `Date` ("Provided value
 * cannot be bound to SQLite parameter"), while the drivers behind every other
 * adapter do. `@sqb/builder`'s `dateToText` is the rule, so a value bound here
 * and read back through {@link readDateColumns} is unchanged.
 */
export function writeDateParam(value: any): any {
  return value instanceof Date ? dateToText(value) : value;
}
