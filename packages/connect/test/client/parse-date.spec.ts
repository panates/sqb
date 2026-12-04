import { expect } from 'expect';
import { parseDateText } from '../../src/client/parse-date.js';

/*
 * These assertions are written against the local zone on purpose, because that
 * is the contract: a `Date` is a wall time in the process's zone. Run the suite
 * under a non-UTC `TZ` when touching this - under `TZ=UTC` a bug that reads
 * wall time as UTC passes either way.
 */
describe('connect:parseDateText', () => {
  const local = (
    y: number,
    m: number,
    d: number,
    h = 0,
    n = 0,
    s = 0,
    ms = 0,
  ) => new Date(y, m - 1, d, h, n, s, ms);

  it('should read a date-only value as local midnight, not UTC midnight', () => {
    expect(parseDateText('2026-03-11')).toStrictEqual(local(2026, 3, 11));
  });

  it('should read a date-time value without an offset as a local wall time', () => {
    expect(parseDateText('2026-03-11T10:33:45')).toStrictEqual(
      local(2026, 3, 11, 10, 33, 45),
    );
  });

  it('should accept a space between the date and the time', () => {
    expect(parseDateText('2026-03-11 10:33:45')).toStrictEqual(
      local(2026, 3, 11, 10, 33, 45),
    );
  });

  it('should keep milliseconds', () => {
    expect(parseDateText('2026-03-11 10:33:45.400')).toStrictEqual(
      local(2026, 3, 11, 10, 33, 45, 400),
    );
    expect(parseDateText('2026-03-11 10:33:45.4')).toStrictEqual(
      local(2026, 3, 11, 10, 33, 45, 400),
    );
    expect(parseDateText('2026-03-11 10:33:45.123456')).toStrictEqual(
      local(2026, 3, 11, 10, 33, 45, 123),
    );
  });

  it('should accept a value with no seconds', () => {
    expect(parseDateText('2026-03-11 10:33')).toStrictEqual(
      local(2026, 3, 11, 10, 33),
    );
  });

  it('should read an explicit offset as the instant it names', () => {
    const utc = Date.UTC(2026, 2, 11, 7, 33, 45);
    expect(parseDateText('2026-03-11T10:33:45+03:00')?.getTime()).toStrictEqual(
      utc,
    );
    expect(parseDateText('2026-03-11T07:33:45Z')?.getTime()).toStrictEqual(utc);
    expect(parseDateText('2026-03-11T02:33:45-05:00')?.getTime()).toStrictEqual(
      utc,
    );
    expect(parseDateText('2026-03-11T10:33:45+0300')?.getTime()).toStrictEqual(
      utc,
    );
  });

  it("should read PostgreSQL's whole-hour offset, written with no minutes", () => {
    const utc = Date.UTC(2026, 2, 11, 7, 33, 45);
    /* What PostgreSQL itself prints for a `timestamptz`, and what every form
       below used to be: undefined, which left the raw string in the row. */
    expect(parseDateText('2026-03-11 07:33:45+00')?.getTime()).toStrictEqual(
      utc,
    );
    expect(parseDateText('2026-03-11 10:33:45+03')?.getTime()).toStrictEqual(
      utc,
    );
    expect(parseDateText('2026-03-11 02:33:45-05')?.getTime()).toStrictEqual(
      utc,
    );
    expect(
      parseDateText('2026-03-11 07:33:45.400+00')?.getTime(),
    ).toStrictEqual(utc + 400);
  });

  it('should be the inverse of a local wall time, whatever the zone', () => {
    const d = local(2026, 3, 11, 10, 33, 45, 400);
    expect(parseDateText('2026-03-11 10:33:45.400')).toStrictEqual(d);
  });

  it('should tolerate surrounding whitespace', () => {
    expect(parseDateText('  2026-03-11  ')).toStrictEqual(local(2026, 3, 11));
  });

  it('should return undefined for text that is not a date', () => {
    for (const s of [
      '',
      'not a date',
      '10:33:45',
      '2026-03',
      '11/03/2026',
      '2026-03-11T10:33:45+3:00',
      '20260311',
    ])
      expect(parseDateText(s)).toStrictEqual(undefined);
  });
});
