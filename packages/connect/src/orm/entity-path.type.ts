import type { PartialDTO } from 'ts-gems';

/** Value types an entity path stops at: they hold data, not further fields. */
type PathLeaf =
  | string
  | number
  | bigint
  | boolean
  | symbol
  | Date
  | RegExp
  | Uint8Array
  | ArrayBuffer
  | Function;

/** Depth counter for {@link EntityPath}: `PrevDepth[D]` is `D - 1`. */
type PrevDepth = [never, 0, 1, 2, 3, 4];

/** The element type of an array, or the type itself. */
type ElementOf<V> = V extends readonly (infer E)[] ? E : V;

/**
 * The dotted field paths of entity type `T`: its property names, plus the
 * paths into `@Embedded` objects and `@Link` targets (`'country'`,
 * `'country.name'`, `'address.city'`). A to-many link (`tags: Tag[]`)
 * continues into its element type. Methods are left out.
 *
 * Paths use property names, not database `fieldName`s, as the repository
 * methods do. They stop after `Depth + 1` segments (4 by default), because
 * links between entities can be cyclic (Customer → Country → customers).
 */
export type EntityPath<T, Depth extends number = 3> = [Depth] extends [never]
  ? never
  : T extends PathLeaf
    ? never
    : T extends object
      ? {
          [K in keyof T & string]-?: NonNullable<T[K]> extends Function
            ? never
            : | K
              | (ElementOf<NonNullable<T[K]>> extends infer V
                  ? V extends PathLeaf
                    ? never
                    : `${K}.${EntityPath<V, PrevDepth[Depth]>}`
                  : never);
        }[keyof T & string]
      : never;

/**
 * A sort item for entity type `T`: an {@link EntityPath}, optionally
 * prefixed with `+` (ascending, the default) or `-` (descending). Any other
 * string is still accepted, so values that come in at runtime (an HTTP query,
 * for example) compile; the repository checks them when the query runs.
 */
export type EntitySortField<T> =
  `${'' | '+' | '-'}${EntityPath<T>}` | (string & {});

/**
 * A projection item for entity type `T`: an {@link EntityPath}, optionally
 * prefixed with `+` (include) or `-` (exclude). Any other string is still
 * accepted, including the comma-separated and bracket forms that
 * `parseFieldsProjection` reads (`'name,city'`, `'country(code,name)'`).
 */
export type EntityProjectionField<T> =
  `${'' | '+' | '-'}${EntityPath<T>}` | (string & {});

/** A projection item without its `+`/`-` prefix. */
type Unsigned<P> = P extends `${'+' | '-'}${infer R}` ? R : P;

/** The first segment of a dotted path. */
type HeadOf<P> = P extends `${infer H}.${string}` ? H : P;

/** The sub-paths below field `K` in the projection items `P` (`'name'` out of `'country.name'`). */
type SubItemsOf<P, K extends string> = P extends unknown
  ? Unsigned<P> extends `${K}.${infer R}`
    ? R
    : never
  : never;

/** The fields one projection level removes: a `-` prefix drops the whole field. */
type ExcludedOf<P> = HeadOf<Unsigned<Extract<P, `-${string}`>>>;

/** The fields one projection level names to include, with or without `+`. */
type ListedOf<P> = HeadOf<Unsigned<Exclude<P, `-${string}`>>>;

/** Whether one projection level names a field without a prefix, which turns off the default fields. */
type PicksOnly<P> = [Exclude<P, `${'+' | '-'}${string}`>] extends [never]
  ? false
  : true;

/** The result type of one field value under its sub-projection `S`. */
type ProjectedValue<V, S extends string> =
  | Extract<V, null>
  | (NonNullable<V> extends infer N
      ? N extends PathLeaf
        ? N
        : N extends readonly (infer E)[]
          ? ProjectedValue<E, S>[]
          : [S] extends [never]
            ? PartialDTO<N>
            : ProjectedLevel<N, S>
      : never);

/** The result type of one projection level of entity type `T`. */
type ProjectedLevel<T, P extends string> = {
  [
    K in keyof T & string as K extends ExcludedOf<P>
      ? never
      : NonNullable<T[K]> extends Function
        ? never
        : PicksOnly<P> extends true
          ? K extends ListedOf<P>
            ? K
            : never
          : K
  ]?: ProjectedValue<T[K], SubItemsOf<P, K>>;
};

/**
 * The result type of a repository call on entity type `T` with the
 * projection items `P`, following what `FindCommand` selects:
 *
 * - When a level names a field without a prefix, only the named fields
 *   come back (`['givenName', 'country.name']`).
 * - When it names fields only with `+` or `-`, the default fields come back,
 *   `+` fields are added and `-` fields are left out.
 * - A dotted path applies the same rules one level down, in the object or
 *   link target the first segment names.
 *
 * Fields stay optional, as in `PartialDTO<T>`. The type cannot see which
 * fields are `exclusive`, so in the default case it keeps them. When a
 * projection item is not a known path (a runtime string, or the comma or
 * bracket forms), the result falls back to `PartialDTO<T>`.
 */
export type ProjectedDTO<T, P extends string> = string extends P
  ? PartialDTO<T>
  : [Exclude<P, `${'' | '+' | '-'}${EntityPath<T>}`>] extends [never]
    ? ProjectedLevel<T, P>
    : PartialDTO<T>;
