import { Entity } from './decorators/entity.decorator.js';
import { REPOSITORY_KEY } from './orm.const.js';
import type { Repository } from './repository.class.js';

/**
 * An optional base class for entity classes. It adds a constructor that
 * copies column values from an object, and the instance methods
 * `destroy()` and `exists()`, which use the repository the instance was
 * loaded through. A plain `@Entity` class works with repositories just as
 * well.
 *
 * @example
 * ```ts
 * @Entity('countries')
 * export class Country extends BaseEntity {
 *   @PrimaryKey()
 *   @Column()
 *   declare code: string;
 *
 *   @Column()
 *   declare name: string;
 * }
 *
 * const country = new Country({ code: 'TR', name: 'Türkiye' });
 * ```
 */
export class BaseEntity {
  private [REPOSITORY_KEY]?: Repository<any>;

  /**
   * @param partial - Initial values. Only the entity's column fields are copied; other properties are ignored.
   */
  constructor(partial?: any) {
    const fields = Entity.getColumnFieldNames(
      Object.getPrototypeOf(this).constructor,
    );
    if (fields && partial) {
      for (const k of fields)
        if (partial[k] !== undefined) this[k] = partial[k];
    }
  }

  /**
   * Deletes this row through the repository the instance was loaded through.
   *
   * @returns `true` if the row was deleted; `false` if it was not, or the instance has no repository.
   */
  async destroy(): Promise<boolean> {
    const repo = this[REPOSITORY_KEY];
    return !!(repo && repo.delete(this));
  }

  /**
   * Checks through the repository the instance was loaded through whether
   * this row still exists.
   *
   * @returns `true` if the row exists; `false` if it does not, or the instance has no repository.
   */
  async exists(): Promise<boolean> {
    const repo = this[REPOSITORY_KEY];
    return !!(repo && repo.exists(this));
  }

  /** Returns the value `JSON.stringify` uses for this instance: the instance itself. */
  toJSON(): any {
    // this method is a placeholder and will be overwritten by declareEntity() method
    return this;
  }
}
