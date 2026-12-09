import glob from 'fast-glob';
import fs from 'fs/promises';
import path from 'path';
import type { PartialSome, StrictOmit } from 'ts-gems';
import type { MigrationAdapter } from './migration-adapter.js';
import { getCallingFilename } from './utils/get-calling-filename.js';

/**
 * A loaded migration package: a name and the {@link Migration}s, with every
 * glob, file and function resolved. {@link MigrationPackage.load} makes one
 * from a {@link MigrationPackageConfig}. {@link DbMigrator.execute} accepts
 * either form.
 */
export interface MigrationPackage {
  /**
   * The name of the package. It is the key of the package's row in the
   * summary table, so keep it stable and unique within a database.
   */
  name: string;
  /** A free-text description. The migrator does not use it. */
  description?: string;
  /** The migrations, sorted by `version` in ascending order. */
  migrations: Migration[];
  /** The directory that glob patterns in the package were resolved against. */
  baseDir: string;
  /** Not used by the migrator. */
  informationTableName?: string;
}

/**
 * One version step of a package: the `version` it brings the database to,
 * and the tasks that do it.
 */
export interface Migration {
  /**
   * The version this migration brings the database to. Migrations run in
   * ascending `version` order. Two migrations of a package cannot have the
   * same version.
   */
  version: number;
  /** The tasks to run for this version, in order. */
  tasks: MigrationTask[];
  /**
   * The directory of this migration, relative to the package's `baseDir`.
   * Task glob patterns of the migration are resolved against it. It is the
   * folder of the `migration.*` file for a migration found by a glob, and
   * `''` otherwise.
   */
  baseDir: string;
  /**
   * Do not use. No migration adapter can back up a database. If any
   * migration in the package has `backup: true`, {@link DbMigrator.execute}
   * fails every run with "Database backup is not supported by" followed by
   * the adapter class name, even when that migration is already applied.
   * Nothing is backed up, and no migration runs.
   *
   * @deprecated The flag never backed anything up. Since 6.3.0 it makes
   *   every run fail. For a run that leaves no trace when it fails, use
   *   `transaction: 'run'` (see {@link DbMigratorOptions.transaction}).
   */
  backup?: boolean;
}

/**
 * One task of a migration: a SQL script, rows to insert, or a custom
 * function. Use {@link isSqlScriptMigrationTask},
 * {@link isInsertDataMigrationTask} and {@link isCustomMigrationTask} to
 * tell them apart.
 */
export type MigrationTask =
  SqlScriptMigrationTask | CustomMigrationTask | InsertDataMigrationTask;

/** Fields common to every {@link MigrationTask} kind. */
export interface BaseMigrationTask {
  /**
   * The title of the task. It appears in the events table and in error
   * messages. For a task loaded from a file without a title:
   *
   * - a `.task.sql` file gets the file name without `.sql`
   *   (`v010.task.sql` gets `v010.task`);
   * - a SQL script task from another task file gets `'Run sql script'`;
   * - an insert data task gets `'Migrate data into <tableName>'`;
   * - a custom task gets `'Run custom function'`.
   *
   * An inline task keeps the title it has.
   */
  title?: string;
  /** The file the task was loaded from. Set when the task is loaded from a file. */
  filename?: string;
}

/** A task that runs a SQL script against the target database. */
export interface SqlScriptMigrationTask extends BaseMigrationTask {
  /**
   * The SQL script, written for the target dialect. Every `$(name)` in it is
   * replaced with a script variable before it runs (see
   * {@link DbMigratorOptions.scriptVariables}).
   *
   * Or a function, which may be `async`, that returns the script. It gets
   * one object with `migrationPackage`, `migration`, `task` and
   * `variables`. If it does not return a string, the task does nothing.
   */
  script: string | Function;
}

/** A task that inserts rows into a table, one `INSERT` per row. */
export interface InsertDataMigrationTask extends BaseMigrationTask {
  /** The table to insert into. */
  tableName: string;
  /** The rows to insert. Each row maps column names to values. */
  rows: Record<string, any>[];
}

/** A task that runs a function, for work the other task kinds cannot do. */
export interface CustomMigrationTask extends BaseMigrationTask {
  /**
   * The function to run. It may be `async`.
   *
   * `connection` is the native driver connection the adapter uses, so its
   * type depends on the dialect: a `postgrejs` `Connection` for PostgreSQL,
   * a `mysql2/promise` `Connection` for MySQL, a `mariadb` `Connection` for
   * MariaDB, an `mssql` `ConnectionPool` for SQL Server, an `oracledb`
   * `Connection` for Oracle. For SQLite it is the database object of
   * `@sqb/sqlite`, a thin wrapper around `node:sqlite` (or `bun:sqlite`)
   * with `exec(sql)` and `prepare(sql)`.
   * `adapter` is the {@link MigrationAdapter} running the task.
   */
  fn: (connection: any, adapter: MigrationAdapter) => void | Promise<void>;
}

/** Narrows a {@link MigrationTask} to {@link SqlScriptMigrationTask}. */
export function isSqlScriptMigrationTask(x: any): x is SqlScriptMigrationTask {
  return (
    typeof x === 'object' &&
    (typeof x.script === 'string' || typeof x.script === 'function')
  );
}

/** Narrows a {@link MigrationTask} to {@link InsertDataMigrationTask}. */
export function isInsertDataMigrationTask(
  x: any,
): x is InsertDataMigrationTask {
  return (
    typeof x === 'object' &&
    typeof x.tableName === 'string' &&
    Array.isArray(x.rows)
  );
}

/** Narrows a {@link MigrationTask} to {@link CustomMigrationTask}. */
export function isCustomMigrationTask(x: any): x is CustomMigrationTask {
  return typeof x === 'object' && typeof x.fn === 'function';
}

/**
 * A migration package as you write it. Pass it to
 * {@link DbMigrator.execute} or to {@link MigrationPackage.load}.
 *
 * @example
 * ```ts
 * const config: MigrationPackageConfig = {
 *   name: 'my-app',
 *   baseDir: import.meta.dirname,
 *   migrations: ['migrations/**'],
 * };
 * ```
 */
export interface MigrationPackageConfig extends PartialSome<
  StrictOmit<MigrationPackage, 'migrations'>,
  'baseDir'
> {
  /**
   * The migrations. Each entry is one of:
   *
   * - an inline {@link MigrationConfig};
   * - a function, which may be `async`, that returns one;
   * - a glob pattern, relative to `baseDir`. Every matched file named
   *   `migration.json`, `migration.js`, `migration.ts`, `migration.cjs`,
   *   `migration.mjs`, `migration.mts` or `migration.cts` is loaded. A
   *   `.json` file is parsed; the others are imported, and the migration can
   *   be the default export, `module.exports` or the named exports
   *   `version` and `tasks`. A file is used when it has a `version` and a
   *   `tasks` array.
   *
   * The order does not matter: the migrations are sorted by version.
   */
  migrations: (
    | string
    | MigrationConfig
    | (() => MigrationConfig)
    | (() => Promise<MigrationConfig>)
  )[];
}

/**
 * One migration as you write it: an entry of
 * {@link MigrationPackageConfig.migrations}, or the content of a
 * `migration.*` file. Loading it gives a {@link Migration}.
 *
 * @example
 * ```json
 * { "version": 13, "tasks": ["*.task.sql"] }
 * ```
 */
export interface MigrationConfig extends StrictOmit<
  Migration,
  'tasks' | 'baseDir'
> {
  /**
   * The tasks of the migration, in order. Each entry is one of:
   *
   * - an inline {@link MigrationTask};
   * - a function, which may be `async`, that returns one. It is called once,
   *   with no arguments, when the package is loaded;
   * - a glob pattern, relative to the directory of the migration. Matched
   *   files whose name ends in `.task.sql`, `.task.json`, `.task.js`,
   *   `.task.ts`, `.task.cjs` or `.task.mjs` become tasks, sorted by path.
   *   A `.task.sql` file is a SQL script task. The other files hold a task
   *   object: the default export, `module.exports`, or named exports such
   *   as `script`.
   */
  tasks: (
    | string
    | MigrationTask
    | (() => MigrationTask)
    | (() => Promise<MigrationTask>)
  )[];
}

export namespace MigrationPackage {
  /**
   * Loads a {@link MigrationPackageConfig}: expands the glob patterns, loads
   * the `migration.*` and `*.task.*` files, calls the functions, and sorts
   * the migrations by version. {@link DbMigrator.execute} calls it for you
   * when you pass a config.
   *
   * Without `baseDir`, glob patterns are resolved against the directory of
   * the file that called this function. ({@link DbMigrator.execute} fills
   * in the directory of its own caller before it calls this function.)
   *
   * @param asyncConfig - The package to load.
   * @returns The loaded package.
   * @throws TypeError If `migrations` is not an array.
   * @throws Error If two migrations have the same version, or a file cannot
   *   be loaded or parsed.
   */
  export async function load(
    asyncConfig: MigrationPackageConfig,
  ): Promise<MigrationPackage> {
    const baseDir = asyncConfig.baseDir || path.dirname(getCallingFilename(1));

    const out: MigrationPackage = {
      ...asyncConfig,
      baseDir,
      migrations: [],
    };

    if (!Array.isArray(asyncConfig.migrations)) {
      throw new TypeError(
        'You must provide array of MigrationConfig in "migrations" property',
      );
    }

    if (asyncConfig.migrations?.length) {
      const srcMigrations: MigrationConfig[] = [];
      const trgMigrations: Migration[] = [];
      out.migrations = trgMigrations;
      let x: any;
      for (x of asyncConfig.migrations) {
        x = typeof x === 'function' ? await x() : x;
        if (typeof x === 'object' && x.tasks) srcMigrations.push(x);
        else if (typeof x === 'string') {
          srcMigrations.push(
            ...(await loadMigrations(baseDir, x.replace(/\\/g, '/'))),
          );
        }
      }

      srcMigrations.sort((a, b) => a.version - b.version);

      const seenVersions = new Set<number>();
      for (const m of srcMigrations) {
        if (seenVersions.has(m.version))
          throw new Error(
            `Migration package "${asyncConfig.name}" has more than one migration defined for version ${m.version}`,
          );
        seenVersions.add(m.version);
      }

      for (const migration of srcMigrations) {
        const trgMigration: Migration = {
          baseDir: '',
          ...migration,
          tasks: [],
        };
        trgMigrations.push(trgMigration);
        const srcTasks = migration.tasks;
        trgMigration.tasks = [];
        for (const src of srcTasks) {
          const t = typeof src === 'function' ? await src() : src;
          if (typeof t === 'object') {
            trgMigration.tasks.push(t);
          } else if (typeof t === 'string') {
            let pattern = t.replace(/\\/g, '/');
            pattern = path.resolve(
              path.join(baseDir, trgMigration.baseDir, pattern),
            );
            const files = await glob(pattern, {
              absolute: true,
              onlyFiles: true,
            });
            files.sort();
            for (const filename of files) {
              const ext = path.extname(filename).toLowerCase();
              if (!path.basename(filename, ext).endsWith('.task')) continue;
              if (ext === '.sql') {
                const script = await fs.readFile(filename, 'utf-8');
                trgMigration.tasks.push({
                  title: path.basename(filename, ext),
                  filename,
                  script,
                } satisfies SqlScriptMigrationTask);
              } else if (
                ['.json', '.js', '.ts', '.cjs', '.mjs'].includes(ext)
              ) {
                try {
                  const json: any =
                    ext === '.json'
                      ? JSON.parse(await fs.readFile(filename, 'utf-8'))
                      : moduleToObject(await import(filename), isTaskLike);
                  if (!json || typeof json !== 'object') continue;
                  if (json.script) {
                    json.title = json.title || 'Run sql script';
                    json.filename = filename;
                    trgMigration.tasks.push(
                      json satisfies SqlScriptMigrationTask,
                    );
                    continue;
                  }
                  if (json.tableName && json.rows) {
                    json.title =
                      json.title || 'Migrate data into ' + json.tableName;
                    json.filename = filename;
                    trgMigration.tasks.push(
                      json satisfies InsertDataMigrationTask,
                    );
                    continue;
                  }
                  if (typeof json.fn === 'function') {
                    json.title = json.title || 'Run custom function';
                    json.filename = filename;
                    trgMigration.tasks.push(json satisfies CustomMigrationTask);
                  }
                } catch (e: any) {
                  e.message = `Error in ${filename}\n` + e.message;
                  throw e;
                }
              }
            }
          }
        }
      }
    }

    return out;
  }
}

/**
 * Globs for `migration.*` files matching
 * `pattern` under `baseDir`, importing (or, for `.json`, parsing) each one
 * and keeping those that look like a {@link MigrationConfig} (a numeric
 * `version` plus a `tasks` array). Each result's `baseDir` is set to its
 * containing directory, relative to the package's own `baseDir`, so a
 * task glob declared on it resolves relative to where the migration file
 * itself lives rather than the package root.
 *
 * @throws Error If a matched `.json` file fails to parse.
 */
async function loadMigrations(
  baseDir: string,
  pattern: string,
): Promise<Migration[]> {
  const out: Migration[] = [];
  const files = await glob(path.join(baseDir, pattern), {
    absolute: true,
    onlyFiles: true,
  });
  for (const filename of files) {
    const ext = path.extname(filename).toLowerCase();
    if (path.basename(filename, ext) !== 'migration') continue;
    let json: any;
    if (['.js', '.ts', '.cjs', '.mjs', '.mts', '.cts'].includes(ext)) {
      json = moduleToObject(await import(filename), isMigrationLike);
    } else if (ext === '.json') {
      try {
        json = JSON.parse(await fs.readFile(filename, 'utf-8'));
      } catch (e: any) {
        e.message = `Error in ${filename}\n` + e.message;
        throw e;
      }
    }
    if (
      json &&
      typeof json === 'object' &&
      json.version &&
      Array.isArray(json.tasks)
    ) {
      json.baseDir = path.relative(baseDir, path.dirname(filename));
      out.push(json);
    }
  }
  return out;
}

/** Whether `x` has the fields of a task object. */
function isTaskLike(x: any): boolean {
  return (
    x.script != null ||
    (x.tableName != null && x.rows != null) ||
    typeof x.fn === 'function'
  );
}

/** Whether `x` has the fields of a {@link MigrationConfig}. */
function isMigrationLike(x: any): boolean {
  return x.version != null && x.tasks != null;
}

/**
 * Returns a plain, writable copy of the object an imported task or
 * migration module holds. The object can be the module's named exports
 * (`export const script = ...`), its default export (ESM
 * `export default {...}` or CommonJS `module.exports = {...}`), or the
 * `default` of a transpiled CommonJS module (`exports.default = {...}`).
 * A module namespace object cannot be written to, so the result is always a
 * copy.
 */
function moduleToObject(mod: any, matches: (x: any) => boolean): any {
  let x = mod;
  for (let i = 0; i < 2; i++) {
    if (!x || typeof x !== 'object' || matches(x)) break;
    if (x.default && typeof x.default === 'object') x = x.default;
    else break;
  }
  if (!x || typeof x !== 'object') return x;
  const out = { ...x };
  if (x === mod) delete out.default;
  delete out.__esModule;
  return out;
}
