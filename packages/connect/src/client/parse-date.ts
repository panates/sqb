/**
 * The one rule for reading a date out of a driver that hands it over as
 * text instead of a `Date`, so every dialect answers the same way.
 *
 * It is the inverse of `@sqb/builder`'s `dateToText()`: a `Date` in SQB is a
 * wall time in the process's zone, and a zone-less column holds a wall time,
 * so text with no offset is read in the local zone and text with an offset is
 * read as the instant that offset names. Written and read back, a value is
 * unchanged in any zone.
 *
 * The local zone is applied by building the `Date` from its parts rather than
 * by handing the string to `new Date()`, because the built-in parser reads a
 * date-only string as UTC while reading a date-time string as local, and
 * accepts a space between the date and the time only as an extension. Going
 * through the parts gives every accepted form the same meaning on every
 * runtime.
 */

/**
 * `YYYY-MM-DD`, optionally followed by a time (separated by `T` or a space)
 * with optional fractional seconds and an optional `Z`/`±HH[:MM]` offset.
 *
 * The offset's minutes are optional because PostgreSQL writes a whole-hour
 * offset without them - `2026-12-04 11:05:22+00` is its own output for a
 * `timestamptz` - and requiring them made every such value unparseable.
 */
const DATE_TEXT =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.(\d{1,9}))?\s*(Z|[+-]\d{2}(?::?\d{2})?)?)?$/;

/**
 * Reads a SQL date/time string into a `Date`, or returns `undefined` when the
 * text is not one of the accepted forms - the caller then leaves the value as
 * it came, rather than passing on an `Invalid Date`.
 *
 * - `2026-03-11` becomes local midnight on that date, which is what a driver
 *   returning a `DATE` column as a `Date` gives.
 * - `2026-03-11 10:33:45` and `2026-03-11T10:33:45.400` become that wall time
 *   in the process's zone.
 * - `2026-03-11T10:33:45Z` and `2026-03-11T10:33:45+03:00` name an instant and
 *   keep it, so the zone the process runs in does not change which moment it
 *   is. `+0300` and PostgreSQL's whole-hour `+03` mean the same thing.
 *
 * @param text - The column's text, as the driver returned it.
 * @returns The `Date` the text stands for, or `undefined` if it is not a
 *   date/time string.
 */
export function parseDateText(text: string): Date | undefined {
  const m = DATE_TEXT.exec(text.trim());
  if (!m) return undefined;
  const [, year, month, day, hour, minute, second, fraction, offset] = m;
  /* Milliseconds, whatever precision the source carried. */
  const ms = fraction ? Math.floor(Number('0.' + fraction) * 1000) : 0;
  if (offset) {
    const utc = Date.UTC(
      +year,
      +month - 1,
      +day,
      +(hour || 0),
      +(minute || 0),
      +(second || 0),
      ms,
    );
    if (offset === 'Z') return new Date(utc);
    const sign = offset[0] === '-' ? -1 : 1;
    const digits = offset.slice(1).replace(':', '');
    const oh = +digits.slice(0, 2);
    /* Minutes only when they are there: `+03` carries none, and reading them
       off an empty slice gave `NaN`, which moved the value to an Invalid Date
       rather than leaving the text alone. */
    const om = digits.length > 2 ? +digits.slice(2) : 0;
    return new Date(utc - sign * (oh * 60 + om) * 60_000);
  }
  /* No offset: the text is a wall time, so read it in the local zone. */
  return new Date(
    +year,
    +month - 1,
    +day,
    +(hour || 0),
    +(minute || 0),
    +(second || 0),
    ms,
  );
}
