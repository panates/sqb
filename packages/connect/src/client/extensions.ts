import type { Adapter } from './adapter.js';

/**
 * The process-wide list of registered {@link Adapter}s. Each `@sqb/*`
 * adapter package registers itself when it is imported, so
 * `import '@sqb/postgres'` is enough for
 * `new SqbClient({ dialect: 'postgres' })` to find it. You only call this
 * class yourself when you write an adapter. All members are static.
 *
 * @example
 * ```ts
 * import { AdapterRegistry } from '@sqb/connect';
 * import { MyAdapter } from './my-adapter.js';
 *
 * AdapterRegistry.register(new MyAdapter());
 * ```
 */
export class AdapterRegistry {
  protected static adapters: Adapter[] = [];

  /** Number of currently registered adapters, across all drivers/dialects. */
  static get size(): number {
    return this.adapters.length;
  }

  /**
   * Registers one or more adapters. Adapter packages call this when they
   * are imported, so you only need it for a custom adapter.
   *
   * @param adapters - The adapters to register.
   * @throws TypeError If an adapter has no `driver` property.
   */
  static register(...adapters: Adapter[]): void {
    for (const adapter of adapters) {
      if (!adapter.driver)
        throw new TypeError('A DatabaseAdapter must contain "driver" property');
      this.adapters.push(adapter);
    }
  }

  /** Iterates all registered adapters, in registration order. */
  static forEach(
    callback: (value: Adapter, index: number) => void,
    thisArg?: any,
  ) {
    return this.adapters.forEach(callback, thisArg);
  }

  /** Returns an iterator over all registered adapters, across every driver/dialect. */
  static items(): IterableIterator<Adapter> {
    return this.adapters.values();
  }

  /**
   * Removes one or more previously registered adapters (matched by
   * reference). No-op for an adapter that isn't currently registered.
   */
  static unRegister(...extensions: Adapter[]) {
    this.adapters = this.adapters.filter(x => !extensions.includes(x));
  }

  /** Returns every adapter registered for the given dialect name (more than one driver can serve a dialect). */
  static getAll(dialect: string): Adapter[] {
    return this.adapters.filter(x => x.dialect === dialect);
  }

  /** Returns the adapter registered at the given index (registration order), or `undefined` if out of range. */
  static get(index: number): Adapter | undefined {
    return this.adapters[index];
  }

  /** Returns the first registered adapter for the given dialect name, or `undefined` if none is registered. */
  static findDialect(dialect: string): Adapter | undefined {
    return this.adapters.find(x => x.dialect === dialect);
  }

  /**
   * Returns the first registered adapter for the given driver name, or
   * `undefined` if none is registered.
   *
   * @param dialect - The driver name to look for (compared with `Adapter.driver`), for example `'postgrejs'`.
   */
  static findDriver(dialect: string): Adapter | undefined {
    return this.adapters.find(x => x.driver === dialect);
  }

  /** Checks whether the given adapter instance is currently registered. */
  static has(extension: Adapter): boolean {
    return !!this.adapters.find(x => x === extension);
  }
}
