import path from 'path';
import type {
  Migration,
  MigrationPackage,
  MigrationTask,
} from './migration-package.js';
import type { MigrationStatus } from './types.js';

/**
 * Base class of the dialect-specific migration backends. There is one
 * subclass for each supported dialect. They are internal: {@link DbMigrator}
 * creates the one that matches `connection.dialect`, and a
 * {@link CustomMigrationTask} gets it as the second argument of `fn`.
 *
 * An adapter creates and updates the bookkeeping tables (the summary table
 * with the package's version and status, and the event log), runs each
 * {@link MigrationTask} against the database, and holds a lock so that two
 * runs of the same package do not run at the same time.
 */
export abstract class MigrationAdapter {
  /** The migration package's name, as tracked in the bookkeeping table. */
  abstract readonly packageName: string;
  /** The package's last-recorded run status (see {@link MigrationStatus}). */
  abstract readonly status: MigrationStatus;
  /** The package's last-recorded applied migration version. */
  abstract readonly version: number;

  /** Closes the underlying database connection. */
  abstract close(): Promise<void>;

  /** Re-reads {@link status}/{@link version} from the bookkeeping table - used after acquiring the schema lock, in case another process advanced them while this one was waiting. */
  abstract refresh(): Promise<void>;

  /** Persists a new {@link status} and/or {@link version} to the bookkeeping table. */
  abstract update(info: {
    status?: MigrationStatus;
    version?: number;
  }): Promise<void>;

  /** Appends one entry to the migration event log, recording a task's start, success, or failure. */
  abstract writeEvent(event: MigrationAdapter.Event): Promise<void>;

  /** Runs one {@link MigrationTask} (a SQL script, a batch of row inserts, or a custom function) against the target database, with `variables` available for `$(name)` substitution in SQL-script tasks. */
  abstract executeTask(
    migrationPackage: MigrationPackage,
    migration: Migration,
    task: MigrationTask,
    variables: Record<string, any>,
  ): Promise<void>;

  /** Acquires an advisory lock (mechanism varies by dialect - see each subclass) so a concurrent migration run against the same package waits rather than racing on the bookkeeping tables. */
  abstract lockSchema(): Promise<void>;

  /** Releases the lock acquired by {@link lockSchema}. */
  abstract unlockSchema(): Promise<void>;

  /**
   * Whether this adapter can run migrations inside a transaction (see
   * `DbMigratorOptions.transaction`): the dialect must support
   * transactional DDL, and the adapter must implement
   * {@link startTransaction}/{@link commit}/{@link rollback}. `false` here,
   * overridden by the adapters that can.
   */
  get supportsTransactions(): boolean {
    return false;
  }

  /**
   * Begins a transaction on the adapter's connection. Only called when
   * {@link supportsTransactions} is `true`.
   *
   * @throws Error In the base class, which has no transaction support.
   */
  startTransaction(): Promise<void> {
    return Promise.reject(this._noTransactionSupport());
  }

  /**
   * Commits the transaction begun by {@link startTransaction}.
   *
   * @throws Error In the base class, which has no transaction support.
   */
  commit(): Promise<void> {
    return Promise.reject(this._noTransactionSupport());
  }

  /**
   * Rolls back the transaction begun by {@link startTransaction}.
   *
   * @throws Error In the base class, which has no transaction support.
   */
  rollback(): Promise<void> {
    return Promise.reject(this._noTransactionSupport());
  }

  /**
   * Finds, in a SQL script about to run inside a transaction, the first
   * statement the dialect refuses to run in a transaction block (for
   * PostgreSQL: `CREATE INDEX CONCURRENTLY`, `VACUUM`, `CREATE DATABASE`,
   * ...), or a transaction-control statement that would cut the run's own
   * transaction short. Returns that statement's text, or `undefined` if
   * the script is fine. Nothing is flagged by default; adapters with
   * transaction support override this.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  findNonTransactionalStatement(script: string): string | undefined {
    return undefined;
  }

  /**
   * Throws if `script` holds a statement that cannot run inside a
   * transaction block (see {@link findNonTransactionalStatement}), naming
   * the task and its file.
   *
   * @throws Error If the script has such a statement. The message names the
   *   task, its file and the statement.
   */
  assertTransactionalScript(
    script: string,
    task: MigrationTask,
    migrationPackage: MigrationPackage,
  ): void {
    const statement = this.findNonTransactionalStatement(script);
    if (!statement) return;
    let msg = `Task "${task.title}"`;
    if (task.filename)
      msg +=
        ' (' + path.relative(migrationPackage.baseDir, task.filename) + ')';
    throw new Error(
      msg +
        ' has a statement that cannot run inside a transaction block: ' +
        JSON.stringify(statement) +
        ". Run with transaction: 'none' to apply it.",
    );
  }

  /**
   * Meant to back up the database before a run when a migration in the
   * package has `backup: true`. No adapter implements a backup, so this
   * always rejects, and {@link DbMigrator.execute} fails the run. Use
   * `transaction: 'run'` (see `DbMigratorOptions.transaction`) for a run
   * that leaves no trace when it fails.
   *
   * @throws Error Always. The message is "Database backup is not supported
   *   by" followed by the adapter class name, for example
   *   `PgMigrationAdapter`.
   */
  backupDatabase(): Promise<void> {
    return Promise.reject(
      new Error(
        `Database backup is not supported by ${this.constructor.name}; ` +
          "run with transaction: 'run' for a run that leaves no trace when it fails",
      ),
    );
  }

  /**
   * Meant to restore the backup made by {@link backupDatabase} after a failed
   * run. No adapter implements it, so it always rejects. It is never called
   * in practice, because {@link backupDatabase} rejects first.
   *
   * @throws Error Always.
   */
  restoreDatabase(): Promise<void> {
    return Promise.reject(
      new Error(
        `Database restore is not supported by ${this.constructor.name}`,
      ),
    );
  }

  private _noTransactionSupport(): Error {
    return new Error(
      `Transactional migration runs are not supported by ${this.constructor.name}`,
    );
  }

  /** Substitutes every `$(name)` reference in `text` with `variables[name]` (an empty string too), leaving a reference with no matching variable untouched. */
  protected replaceVariables(
    text: string,
    variables: Record<string, string>,
  ): string {
    return text.replace(
      /(\$\((\w+)\))/g,
      (s, ...args: string[]) => variables[args[1]] ?? s,
    );
  }
}

export namespace MigrationAdapter {
  /** What happened to a migration task, as recorded by {@link MigrationAdapter.writeEvent}. */
  export enum EventKind {
    /** The task started. */
    started = 'started',
    /** The task finished without an error. */
    success = 'success',
    /** The task failed. */
    error = 'error',
  }

  /**
   * One row of the migration event log (the `migration_events` table, or
   * its dialect-specific name). {@link DbMigrator.execute} writes a
   * `started` row before each task and a `success` or `error` row after it.
   */
  export interface Event {
    /** What happened. */
    event: EventKind;
    /** The version of the migration the task belongs to. */
    version: number;
    /**
     * A short message, for example `Task "<title>" started`. For an error,
     * the error converted to a string.
     */
    message: string;
    /** The title of the task. */
    title?: string;
    /** The file the task was loaded from, if any. */
    filename?: string;
    /** For an error: the error message and the error's other non-empty properties. */
    details?: string;
  }
}
