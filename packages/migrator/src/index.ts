/**
 * Versioned SQL migrations for the databases that `@sqb/connect` supports.
 *
 * You describe a {@link MigrationPackage}: numbered {@link Migration}s, each
 * with SQL script, insert data or custom function {@link MigrationTask}s.
 * {@link DbMigrator.execute} applies the migrations that the target database
 * does not have yet, in version order. It stores the applied version in
 * bookkeeping tables in the database.
 *
 * @packageDocumentation
 */
export * from './constants.js';
export * from './db-migrator.js';
export * from './migration-adapter.js';
export * from './migration-package.js';
export * from './types.js';
