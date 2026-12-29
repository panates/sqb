import '@sqb/sqlite-dialect';
import type { Adapter, ClientConfiguration } from '@sqb/connect';
import path from 'path';
import { openDatabase } from './drivers/index.js';
import type { NativeDatabase } from './drivers/types.js';
import { SqliteConnection } from './sqlite-connection.js';

/**
 * An open (or opening) native database plus a count of the SQB connections
 * currently sharing it, used by `dbCache` to close a shared database once its
 * last connection releases it. The open promise is cached, not the handle,
 * so connects that start before the open finishes share one handle too.
 */
interface CachedDatabase {
  db: Promise<NativeDatabase>;
  refCount: number;
}

/*
 * Open native databases keyed by resolved file path, shared across
 * concurrent SQB connections opened against the same file - SQLite has no
 * connection pooling of its own, so a second `connect()` call for a file
 * already open reuses the same native handle (refcounted) rather than
 * opening it twice. An in-memory database (`:memory:` or `:memory:name`)
 * is cached too (so multiple connections can see the same in-memory data)
 * but is never refcount-closed by `SqliteAdapter.connect`'s closer -
 * only `closeMemoryDatabase` closes one, since closing it on the
 * last connection's `close()` would silently discard that in-memory data
 * for any code still expecting to reopen it by name.
 */
const dbCache = new Map<string, CachedDatabase>();

/**
 * The `@sqb/connect` {@link Adapter} for SQLite, built on `node:sqlite` on
 * Node.js or `bun:sqlite` on Bun. Importing `@sqb/sqlite` registers one
 * instance with `AdapterRegistry`, so you do not create it yourself.
 */
export class SqliteAdapter implements Adapter {
  /** The driver name, `'sqlite'`. Matches `ClientConfiguration.driver`. */
  driver = 'sqlite';
  /** The dialect name, `'sqlite'`. Matches `ClientConfiguration.dialect`. */
  dialect = 'sqlite';
  /** Cursor-mode queries are supported. */
  features: Adapter.Features = {
    cursor: true,
  };

  /**
   * Opens the SQLite database named by `config.database`, or reuses it when
   * it is already open. Only `database` is read from `config`;
   * `driverOptions` is not used.
   *
   * - A file path is resolved against the current working directory.
   *   Connections to the same file share one database handle, and the file
   *   is closed when the last of them closes.
   * - `':memory:'` or `':memory:name'` opens an in-memory database. The name
   *   is all the text after `':memory:'`, and any characters are allowed, so
   *   a value that starts with `':memory:'` never opens a file. Each name is
   *   a separate database, and connections with the same name share it. It
   *   stays open when its connections close; call
   *   {@link closeMemoryDatabase} to close it.
   *
   * @param config - The client configuration.
   * @returns The connection, a {@link SqliteConnection}.
   * @throws Error If `config.database` is not set, or the database cannot be
   *   opened.
   */
  async connect(config: ClientConfiguration): Promise<Adapter.Connection> {
    if (!config.database)
      throw new Error('You must provide a sqlite database file');

    // Any text after the prefix is the name, so that a name such as
    // `:memory:my-db` does not fall through to a file path.
    const isMemory = config.database.startsWith(':memory:');
    const dbName = isMemory ? config.database : path.resolve(config.database);

    let entry = dbCache.get(dbName);
    if (!entry) {
      // SQLite only knows the bare `:memory:`; a `:memory:name` passed
      // through as-is would open a file of that name. Every name gets its
      // own `:memory:` handle, kept apart by the cache key.
      entry = {
        db: openDatabase(isMemory ? ':memory:' : dbName),
        refCount: 0,
      };
      dbCache.set(dbName, entry);
    }
    // Counted before the await, so a connection that closes meanwhile does
    // not close the handle this one is about to get.
    if (!isMemory) entry.refCount++;

    const _entry = entry;
    let intlDb: NativeDatabase;
    try {
      intlDb = await _entry.db;
    } catch (e) {
      // Let the next connect try to open it again.
      if (dbCache.get(dbName) === _entry) dbCache.delete(dbName);
      throw e;
    }

    return new SqliteConnection(intlDb, () => {
      if (isMemory) return;
      if (--_entry.refCount <= 0) {
        intlDb.close();
        if (dbCache.get(dbName) === _entry) dbCache.delete(dbName);
      }
    });
  }
}

/**
 * Closes an in-memory database that {@link SqliteAdapter.connect} opened.
 * Closing its connections does not close an in-memory database, so this is
 * the way to free it, for example after tests. The next connection to the
 * same name starts with an empty database.
 *
 * @param name - The `config.database` value it was opened with, such as
 *   `':memory:'` or `':memory:name'`. Defaults to `':memory:'`. Nothing
 *   happens if no such database is open.
 */
export async function closeMemoryDatabase(name?: string): Promise<void> {
  const memoryDbName = name || ':memory:';
  const entry = dbCache.get(memoryDbName);
  if (entry) {
    dbCache.delete(memoryDbName);
    const memDb = await entry.db.catch(() => undefined);
    memDb?.close();
  }
}
