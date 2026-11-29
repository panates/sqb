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
