import { getDirname } from 'cross-dirname';
import { expect } from 'expect';
import path from 'path';
import {
  isInsertDataMigrationTask,
  isSqlScriptMigrationTask,
  MigrationPackage,
  type SqlScriptMigrationTask,
} from '../src/migration-package.js';

describe('migrator:MigrationPackage', () => {
  it('should load sync', async () => {
    const pkg = await MigrationPackage.load({
      name: 'test',
      migrations: [
        {
          version: 1,
          tasks: [],
        },
      ],
    });
    expect(pkg).toEqual({
      name: 'test',
      baseDir: getDirname(),
      migrations: [
        {
          version: 1,
          baseDir: '',
          tasks: [],
        },
      ],
    });
  });

  it('should load migrations from sync function', async () => {
    const pkg = await MigrationPackage.load({
      name: 'test',
      migrations: [
        () => ({
          version: 1,
          tasks: [],
        }),
      ],
    });
    expect(pkg).toEqual({
      name: 'test',
      baseDir: getDirname(),
      migrations: [
        {
          version: 1,
          baseDir: '',
          tasks: [],
        },
      ],
    });
  });

  it('should load migrations from async function', async () => {
    const pkg = await MigrationPackage.load({
      name: 'test',
      migrations: [
        async () => ({
          version: 1,
          tasks: [],
        }),
      ],
    });
    expect(pkg).toEqual({
      name: 'test',
      baseDir: getDirname(),
      migrations: [
        {
          version: 1,
          baseDir: '',
          tasks: [],
        },
      ],
    });
  });

  it('should load migrations from glob pattern', async () => {
    const pkg = await MigrationPackage.load({
      name: 'test',
      migrations: ['_support/test2/**/*'],
    });
    expect(pkg.migrations.length).toEqual(2);
    const tasks = pkg.migrations[0].tasks;
    expect(tasks).toBeDefined();
    expect(tasks.length).toEqual(2);
    expect(isSqlScriptMigrationTask(tasks[0])).toBeTruthy();
    expect(isInsertDataMigrationTask(tasks[1])).toBeTruthy();
  });

  it('should load tasks from glob pattern', async () => {
    const pkg = await MigrationPackage.load({
      name: 'test',
      migrations: [
        async () => ({
          version: 1,
          tasks: ['_support/test1/*'],
        }),
      ],
    });
    const tasks = pkg.migrations[0].tasks;
    expect(tasks).toBeDefined();
    expect(tasks.length).toEqual(2);
    expect(isSqlScriptMigrationTask(tasks[0])).toBeTruthy();
    expect(isSqlScriptMigrationTask(tasks[1])).toBeTruthy();
  });
  it('should load migration.mts and migration.cts files', async () => {
    const pkg = await MigrationPackage.load({
      name: 'test',
      baseDir: path.join(getDirname(), '_support/module-formats'),
      migrations: ['migrations/m[12]/*'],
    });
    const versions = pkg.migrations.map(m => m.version);
    expect(versions).toContain(1);
    expect(versions).toContain(2);
  });

  it('should load a migration.mjs file with named exports', async () => {
    const pkg = await MigrationPackage.load({
      name: 'test',
      baseDir: path.join(getDirname(), '_support/module-formats'),
      migrations: ['migrations/m3/*'],
    });
    expect(pkg.migrations.length).toEqual(1);
    expect(pkg.migrations[0].version).toEqual(3);
    expect(pkg.migrations[0].baseDir).toEqual(path.join('migrations', 'm3'));
  });

  it('should load task files with a default export, named exports or module.exports', async () => {
    const pkg = await MigrationPackage.load({
      name: 'test',
      baseDir: path.join(getDirname(), '_support/module-formats'),
      migrations: ['migrations/m3/*'],
    });
    const tasks = pkg.migrations[0].tasks;
    expect(tasks.map(t => (t as SqlScriptMigrationTask).script)).toEqual([
      'select 1',
      'select 2',
      'select 3',
    ]);
    for (const t of tasks) {
      expect(t.title).toEqual('Run sql script');
      expect(t.filename).toBeDefined();
    }
  });

  it('should load tasks given as functions', async () => {
    const pkg = await MigrationPackage.load({
      name: 'test',
      migrations: [
        {
          version: 1,
          tasks: [
            () => ({ script: 'select 1' }),
            async () => ({ script: 'select 2' }),
          ],
        },
      ],
    });
    const tasks = pkg.migrations[0].tasks;
    expect(tasks).toEqual([{ script: 'select 1' }, { script: 'select 2' }]);
  });
});
