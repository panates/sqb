/** The state of a migration package as stored in the summary table of the target database. */
export interface MigrationInfo {
  /** The name of the migration package. */
  packageName: string;
  /** Whether a run of the package is in progress or finished. */
  status: MigrationStatus;
  /** The version of the last migration that was applied completely. */
  version: number;
}

/**
 * The run status of a migration package, as stored in the summary table.
 */
// The migrator writes `busy` when a task starts and `idle` when all tasks of a
// migration are done, but never reads the value back: a run that stopped
// halfway leaves `busy` behind and the next run does not look at it.
export enum MigrationStatus {
  /** No task is running. The last run applied all tasks of its last migration. */
  idle = 'idle',
  /**
   * A task is running, or a run stopped in the middle of a migration
   * (a failed task outside a transaction, or a process that died).
   */
  busy = 'busy',
}
