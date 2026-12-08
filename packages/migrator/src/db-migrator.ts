import type { ClientConfiguration } from '@sqb/connect';
import { AsyncEventEmitter } from 'node-events-async';
import path from 'path';
import { MariadbMigrationAdapter } from './adapters/mariadb-migration-adapter.js';
import { MssqlMigrationAdapter } from './adapters/mssql-migration-adapter.js';
import { MysqlMigrationAdapter } from './adapters/mysql-migration-adapter.js';
import { OracleMigrationAdapter } from './adapters/oracle-migration-adapter.js';
import { PgMigrationAdapter } from './adapters/pg-migration-adapter.js';
import { SqliteMigrationAdapter } from './adapters/sqlite-migration-adapter.js';
import { SqljsMigrationAdapter } from './adapters/sqljs-migration-adapter.js';
import { MigrationAdapter } from './migration-adapter.js';
import {
  isSqlScriptMigrationTask,
  type Migration,
  MigrationPackage,
  type MigrationPackageConfig,
  type MigrationTask,
} from './migration-package.js';
import { MigrationStatus } from './types.js';
import { getCallingFilename } from './utils/get-calling-filename.js';

/**
 * How {@link DbMigrator.execute} wraps a run in transactions. See
 * {@link DbMigratorOptions.transaction}.
 */
export type MigrationTransactionMode = 'run' | 'migration' | 'none';

/** Options for {@link DbMigrator.execute}. */
export interface DbMigratorOptions {
  /**
   * The connection to the target database. `connection.dialect` is required
   * and selects the migration adapter: `'postgres'`, `'oracle'`, `'mysql'`,
   * `'mariadb'`, `'mssql'` or `'sqlite'`.
   *
   * `connection.schema`, when set, is the value of the `$(schema)` script
   * variable.
   */
  connection: ClientConfiguration;
  /**
   * The migrations to apply: a loaded {@link MigrationPackage}, or a
   * {@link MigrationPackageConfig} that `execute()` loads with
   * {@link MigrationPackage.load}.
   *
   * A config without `baseDir` has its glob patterns resolved against the
   * directory of the file that called `execute()`, or against
   * `process.cwd()` when that file cannot be found (for example when
   * `execute()` is called from a bundled or `eval`ed script). Set `baseDir`
   * (for example to `import.meta.dirname`) to be sure.
   */
  migrationPackage: MigrationPackage | MigrationPackageConfig;
  /**
   * Where the bookkeeping tables live. The migrator keeps the package's
   * version and status in a summary table and writes one row per task
   * event to an events table.
   *
   * - PostgreSQL, MySQL, MariaDB, SQL Server: the schema (on MySQL and
   *   MariaDB, the database) of the tables `migration_summary` and
   *   `migration_events`. It is created if it does not exist. Defaults to
   *   `'__migration'`.
   * - Oracle: the schema of the tables `MIGRATION_SUMMARY` and
   *   `MIGRATION_EVENTS`. The schema must already exist. If not given, the
   *   tables are created in the current schema.
   * - SQLite: a prefix of the table names, `<infoSchema>_summary` and
   *   `<infoSchema>_events`. Defaults to `'__migration'`.
   */
  infoSchema?: string;
  /**
   * Extra variables for SQL script tasks. Each `$(name)` in a script is
   * replaced with the value of `name`. The adapter provides `$(schema)`,
   * `$(tablespace)` and `$(owner)` with dialect-specific values;
   * `connection.schema` overrides `$(schema)`, and the values given here
   * override both. A variable set to `''` is replaced with nothing; a
   * `$(name)` with no variable of that name is left in the script as it is.
   */
  scriptVariables?: Record<string, string>;
  /**
   * The highest migration version to apply. Migrations above it are
   * skipped. Defaults to the highest version in the package.
   */
  targetVersion?: number;
  /**
   * How the run is wrapped in transactions, so that a failure leaves the
   * database as it was:
   *
   * - `'run'`: one transaction for the whole run (every pending migration,
   *   its tasks and the bookkeeping rows). It is committed at the end and
   *   rolled back on any error.
   * - `'migration'`: one transaction for each migration. When a later
   *   migration fails, the earlier ones stay applied.
   * - `'none'` (the default): no transaction. Each task is applied as it
   *   runs.
   *
   * Only the PostgreSQL and SQLite adapters support `'run'` and
   * `'migration'`. The MySQL, MariaDB, SQL Server and Oracle adapters refuse
   * them with a `TypeError`.
   *
   * In a transactional run, `execute()` checks the pending script tasks
   * before it applies anything. A script with a statement that cannot run
   * inside a transaction block (on PostgreSQL: `CREATE INDEX CONCURRENTLY`,
   * `VACUUM`, `CREATE DATABASE`, ...) fails the run at that point.
   */
  transaction?: MigrationTransactionMode;
  /**
   * Runs every pending migration inside one transaction, emits the same
   * events as a real run, then rolls back instead of committing. Use it to
   * try a migration package against a database (for example, a restored
   * copy of production) without changing it. Resolves like a real run, and
   * rejects with the error a real run would fail with. Implies
   * `transaction: 'run'`; any other `transaction` mode is refused.
   */
  dryRun?: boolean;
}

/** The payload of the `migration-start` and `migration-finish` events of {@link DbMigrator}. */
export interface DbMigratorMigrationEvent {
  /** The migration that starts or finished. */
  migration: Migration;
  /** The number of migrations in the package, applied and skipped ones included. */
  total: number;
  /** The 0-based position of `migration` in the package, in version order. */
  index: number;
}

/** The payload of the `task-start` and `task-finish` events of {@link DbMigrator}. */
export interface DbMigratorTaskEvent {
  /** The migration the task belongs to. */
  migration: Migration;
  /** The task that starts or finished. */
  task: MigrationTask;
  /** The number of tasks in all migrations of the package. */
  total: number;
  /** The 0-based position of `task` within `migration`. */
  index: number;
}

/**
 * The events of {@link DbMigrator}. A listener may be `async`; `execute()`
 * waits for the promises it returns.
 */
export interface DbMigratorEvents {
  /** Once, before the schema lock is taken. */
  start: () => void | Promise<void>;
  /** If any migration in the package has `backup: true`. The run then fails, see {@link Migration.backup}. */
  backup: () => void | Promise<void>;
  /** Before the tasks of a pending migration run. */
  'migration-start': (event: DbMigratorMigrationEvent) => void | Promise<void>;
  /** Before a task runs. */
  'task-start': (event: DbMigratorTaskEvent) => void | Promise<void>;
  /** After a task succeeds. */
  'task-finish': (event: DbMigratorTaskEvent) => void | Promise<void>;
  /** After all tasks of a migration succeed and the new version is stored. */
  'migration-finish': (event: DbMigratorMigrationEvent) => void | Promise<void>;
  /** A transaction of a transactional run was committed. */
  commit: () => void | Promise<void>;
  /** A transaction was rolled back: on a failure, or at the end of a dry run. */
  rollback: () => void | Promise<void>;
  /** Only after a failed run that took a backup. No adapter can back up, so it is not emitted in practice. */
  restore: () => void | Promise<void>;
  /** Once, after a run that succeeded. */
  finish: () => void | Promise<void>;
}

/**
 * Applies a {@link MigrationPackage} to a database.
 *
 * `DbMigrator` is an `AsyncEventEmitter` from `node-events-async`.
 * Register listeners with `on()`. A listener may be `async`. When
 * `execute()` emits an event, it calls the listeners in the order they
 * were registered, then waits until all the promises they returned have
 * settled before it goes on. The listeners themselves run at the same
 * time. If a listener throws or rejects, `execute()` rejects with that
 * error; work that was already committed or stored stays.
 *
 * Events (see {@link DbMigratorEvents}):
 *
 * | Event | Payload | When |
 * | --- | --- | --- |
 * | `start` | none | Once, before the schema lock is taken. |
 * | `backup` | none | If any migration in the package has `backup: true`. The run then fails, see {@link Migration.backup}. |
 * | `migration-start` | `{ migration, total, index }` | Before the tasks of a pending migration run. |
 * | `task-start` | `{ migration, task, total, index }` | Before a task runs. |
 * | `task-finish` | `{ migration, task, total, index }` | After a task succeeds. |
 * | `migration-finish` | `{ migration, total, index }` | After all tasks of a migration succeed and the new version is stored. |
 * | `commit` | none | A transaction of a transactional run was committed. |
 * | `rollback` | none | A transaction was rolled back: on a failure, or at the end of a dry run. |
 * | `restore` | none | Only after a failed run that took a backup. No adapter can back up, so it is not emitted in practice. |
 * | `finish` | none | Once, after a run that succeeded. |
 *
 * In the migration events, `total` is the number of migrations in the
 * package (applied and skipped ones included) and `index` is the 0-based
 * position of `migration` among them, in version order. In the task
 * events, `total` is the number of tasks in all migrations of the package
 * and `index` is the 0-based position of `task` within `migration`.
 *
 * A failed task is not an emitter event. It is recorded as an `error` row
 * in the events table (see {@link MigrationAdapter.Event}), and `execute()`
 * rejects with the task's error.
 *
 * @example
 * ```ts
 * import { DbMigrator } from '@sqb/migrator';
 *
 * const migrator = new DbMigrator();
 * migrator.on('task-start', ({ task }) => console.log('Running', task.title));
 *
 * await migrator.execute({
 *   connection: { dialect: 'postgres', database: 'my_database' },
 *   migrationPackage: {
 *     name: 'my-app',
 *     baseDir: import.meta.dirname,
 *     migrations: ['migrations/**'],
 *   },
 * });
 * ```
 */
// The per-event payload scales differ (migration index over the whole
// package; task total over the package but task index within the
// migration). Documented as the code does it.
export class DbMigrator extends AsyncEventEmitter<DbMigratorEvents> {
  declare protected adapter: MigrationAdapter;

  /**
   * Applies the pending migrations of a package to the database described
   * by `options.connection`.
   *
   * The steps:
   *
   * 1. Loads the package if a {@link MigrationPackageConfig} was given.
   *    Without `baseDir`, its glob patterns are resolved against the
   *    directory of the file that called `execute()` (see
   *    {@link DbMigratorOptions.migrationPackage}).
   * 2. Connects through the adapter for `connection.dialect`, creates the
   *    bookkeeping tables if they are missing, and reads the version the
   *    database is at.
   * 3. Takes a lock, so that a second run of the same package waits.
   * 4. Runs each migration whose version is above the database's version
   *    and not above the target version, in version order. Within a
   *    migration, the tasks run one after another. A `started` row is
   *    written to the events table before each task, and a `success` or
   *    `error` row after it.
   * 5. Stores the migration's version once all of its tasks succeed. A later
   *    run continues after the last migration that was applied completely.
   *
   * With `options.transaction`, the run (or each migration) runs in a
   * transaction that is rolled back on failure. The `error` row is then
   * written after the rollback, so it is kept; a dry run writes no `error`
   * row. The lock and the connection are released whether the run
   * succeeds or fails.
   *
   * @param options - The connection, the package and how to run it.
   * @returns `true` when every pending migration up to the target version
   *   has been applied (in a dry run: applied and rolled back).
   * @throws TypeError If `connection.dialect` is missing or has no migration
   *   adapter; if `options.transaction` is `'run'` or `'migration'` and the
   *   adapter does not support transactions; if `options.dryRun` is combined
   *   with a `transaction` mode other than `'run'`.
   * @throws Error If `targetVersion` is lower than the lowest version in the
   *   package; if the database's version is more than one below that lowest
   *   version (an earlier migration was never applied); in a transactional
   *   run, if a pending script has a statement that cannot run inside a
   *   transaction block; if any migration in the package has
   *   `backup: true` ("Database backup is not supported by" followed by the
   *   adapter class name).
   * @throws The error a task throws (a SQL error, a rejected custom `fn`,
   *   ...), after the `error` row is written.
   */
  async execute(options: DbMigratorOptions): Promise<boolean> {
    if (!options.connection.dialect)
      throw new TypeError(`You must provide connection.dialect`);

    let packageConfig = options.migrationPackage;
    if (!packageConfig.baseDir) {
      // Must run before the first `await`: the caller's frame is only on the
      // stack while execute() runs synchronously.
      const callerFile = getCallingFilename(1);
      packageConfig = {
        ...packageConfig,
        baseDir: callerFile ? path.dirname(callerFile) : process.cwd(),
      };
    }
    const migrationPackage = await MigrationPackage.load(packageConfig);

    let minVersion = migrationPackage.migrations.reduce(
      (a, m) => Math.min(a, m.version),
      Number.MAX_SAFE_INTEGER,
    );
    if (minVersion === Number.MAX_SAFE_INTEGER) minVersion = 0;
    const maxVersion = migrationPackage.migrations.reduce(
      (a, m) => Math.max(a, m.version),
      0,
    );

    const targetVersion: number = Math.min(
      options?.targetVersion ?? Number.MAX_SAFE_INTEGER,
      maxVersion,
    );

    if (targetVersion && targetVersion < minVersion) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error(
        `Version mismatch. Target schema version (${targetVersion}) is lower than ` +
          `migration package min version (${minVersion})`,
      );
    }

    let migrationAdapter: MigrationAdapter;
    switch (options.connection.dialect) {
      case 'postgres': {
        migrationAdapter = await PgMigrationAdapter.create({
          ...options,
          migrationPackage,
        });
        break;
      }
      case 'oracle': {
        migrationAdapter = await OracleMigrationAdapter.create({
          ...options,
          migrationPackage,
        });
        break;
      }
      case 'mysql': {
        migrationAdapter = await MysqlMigrationAdapter.create({
          ...options,
          migrationPackage,
        });
        break;
      }
      case 'mariadb': {
        migrationAdapter = await MariadbMigrationAdapter.create({
          ...options,
          migrationPackage,
        });
        break;
      }
      case 'mssql': {
        migrationAdapter = await MssqlMigrationAdapter.create({
          ...options,
          migrationPackage,
        });
        break;
      }
      case 'sqlite': {
        // @sqb/sqlite and @sqb/sqljs both register the "sqlite" dialect
        // (they only differ in driver), so the driver name is what tells
        // them apart here.
        migrationAdapter =
          options.connection.driver === 'sqljs'
            ? await SqljsMigrationAdapter.create({
                ...options,
                migrationPackage,
              })
            : await SqliteMigrationAdapter.create({
                ...options,
                migrationPackage,
              });
        break;
      }
      default:
        throw new TypeError(
          `Migration adapter for "${options.connection.dialect}" dialect is not implemented yet`,
        );
    }
    const dryRun = !!options.dryRun;
    const transactionMode: MigrationTransactionMode =
      options.transaction ?? (dryRun ? 'run' : 'none');
    // Whether `backupDatabase()` succeeded, so that there is a backup to restore.
    let backupTaken = false;
    // Whether a transaction this run began is open.
    let inTransaction = false;
    const rollback = async () => {
      inTransaction = false;
      await migrationAdapter.rollback();
      // The adapter's own view of status/version went with the rollback.
      await migrationAdapter.refresh();
      await this.emitAsync('rollback');
    };
    const commit = async () => {
      inTransaction = false;
      await migrationAdapter.commit();
      await this.emitAsync('commit');
    };
    try {
      if (dryRun && transactionMode !== 'run') {
        // noinspection ExceptionCaughtLocallyJS
        throw new TypeError(
          `A dry run needs transaction: 'run', not '${transactionMode}'`,
        );
      }
      if (
        transactionMode !== 'none' &&
        !migrationAdapter.supportsTransactions
      ) {
        // noinspection ExceptionCaughtLocallyJS
        throw new TypeError(
          `Transactional migration runs are not supported by the ` +
            `"${options.connection.dialect}" migration adapter`,
        );
      }
      if (
        migrationAdapter.version &&
        migrationAdapter.version < minVersion - 1
      ) {
        // noinspection ExceptionCaughtLocallyJS
        throw new Error(
          `This package can migrate starting from ${minVersion - 1} but current version is ${migrationAdapter.version}`,
        );
      }

      const { migrations } = migrationPackage;
      // calculate total scripts;
      const total = migrations.reduce((i, x) => i + x.tasks.length, 0);
      const needBackup = !!migrations.find(x => !!x.backup);

      await this.emitAsync('start');
      let task: MigrationTask;

      await migrationAdapter.lockSchema();
      if (needBackup) {
        await this.emitAsync('backup');
        await migrationAdapter.backupDatabase();
        backupTaken = true;
      }

      const isPending = (migration: Migration) =>
        migration.version <= targetVersion &&
        migrationAdapter.version < migration.version;

      if (transactionMode !== 'none') {
        // Fail before anything runs, rather than partway through, on a
        // statement the dialect cannot run inside a transaction block. A
        // script produced by a function is checked by the adapter when it
        // runs, since calling the function here might not be free of side
        // effects.
        for (const migration of migrations.filter(isPending)) {
          for (task of migration.tasks) {
            if (
              isSqlScriptMigrationTask(task) &&
              typeof task.script === 'string'
            )
              migrationAdapter.assertTransactionalScript(
                task.script,
                task,
                migrationPackage,
              );
          }
        }
        if (transactionMode === 'run') {
          await migrationAdapter.startTransaction();
          inTransaction = true;
        }
      }

      // Execute migration tasks
      let migrationIndex = -1;
      for (const migration of migrations) {
        migrationIndex++;
        if (!isPending(migration)) continue;
        if (transactionMode === 'migration') {
          await migrationAdapter.startTransaction();
          inTransaction = true;
        }
        await this.emitAsync('migration-start', {
          migration,
          total: migrations.length,
          index: migrationIndex,
        });
        for (let index = 0; index < migration.tasks.length; index++) {
          task = migration.tasks[index];
          await this.emitAsync('task-start', { migration, task, total, index });
          await migrationAdapter.update({ status: MigrationStatus.busy });
          await migrationAdapter.writeEvent({
            event: MigrationAdapter.EventKind.started,
            version: migration.version,
            title: task.title,
            filename: task.filename,
            message: `Task "${task.title}" started`,
          });
          try {
            await migrationAdapter.executeTask(
              migrationPackage,
              migration,
              task,
              {
                ...(options.connection.schema
                  ? { schema: options.connection.schema }
                  : {}),
                ...options.scriptVariables,
              },
            );
            await migrationAdapter.writeEvent({
              event: MigrationAdapter.EventKind.success,
              version: migration.version,
              title: task.title,
              filename: task.filename,
              message: `Task "${task.title}" completed`,
            });
          } catch (e: any) {
            const errorEvent: MigrationAdapter.Event = {
              event: MigrationAdapter.EventKind.error,
              version: migration.version,
              title: task.title,
              filename: task.filename,
              message: String(e),
              details:
                e.message +
                '\n\n' +
                Object.keys(e)
                  .filter(k => e[k] != null)
                  .map(k => k + ': ' + e[k])
                  .join('\n'),
            };
            if (inTransaction) {
              // Written after the rollback, or it would vanish with it. Not
              // in a dry run, which must leave the database as it was.
              await rollback();
              if (!dryRun) await migrationAdapter.writeEvent(errorEvent);
            } else await migrationAdapter.writeEvent(errorEvent);
            // noinspection ExceptionCaughtLocallyJS
            throw e;
          }
          await this.emitAsync('task-finish', {
            migration,
            task,
            total,
            index,
          });
        }
        await migrationAdapter.update({
          version: migration.version,
          status: MigrationStatus.idle,
        });
        await this.emitAsync('migration-finish', {
          migration,
          total: migrations.length,
          index: migrationIndex,
        });
        if (transactionMode === 'migration') await commit();
      }
      if (transactionMode === 'run') {
        if (dryRun) await rollback();
        else await commit();
      }
    } catch (e) {
      if (inTransaction) {
        try {
          await rollback();
        } catch {
          // The original error is the one to report.
        }
      }
      if (backupTaken) {
        await this.emitAsync('restore');
        await migrationAdapter.restoreDatabase();
      }
      throw e;
    } finally {
      try {
        await migrationAdapter.unlockSchema();
      } finally {
        await migrationAdapter.close();
      }
    }
    await this.emitAsync('finish');
    return true;
  }
}
