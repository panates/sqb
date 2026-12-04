# Migrating from `@sqb/sqljs` to `@sqb/sqlite`

`@sqb/sqljs` is deprecated and will be removed in SQB 7.0.0. It stays published and keeps getting
fixes for anything that breaks until then, but it gets no new work.

## Why

- **`sql.js` reports no declared type for a result column.** It is built without
  `sqlite3_column_decltype`, so the adapter cannot tell a date column from a text one. A date comes
  back as the text SQLite stored, while every other adapter returns a `Date`. `@sqb/sqlite` reads
  the declared type and returns a `Date`, by the same rule the other adapters follow.
- **The reason the package existed is gone.** `sql.js` needed no native build at a time when SQLite
  on Node.js did. Node.js has shipped `node:sqlite` since 22.5 and Bun ships `bun:sqlite`, and
  `@sqb/sqlite` uses whichever is there — so there is still no native build step and no
  `node-gyp`.

## What changes

Both adapters generate SQL through the same [`@sqb/sqlite-dialect`](../packages/sqlite-dialect),
so no query, entity or repository changes.

Install the other package:

```bash
npm uninstall @sqb/sqljs
npm install @sqb/sqlite
```

Then change the import and the driver name:

```diff
-import '@sqb/sqljs';
+import '@sqb/sqlite';
 import { SqbClient } from '@sqb/connect';

 const client = new SqbClient({
-  driver: 'sqljs',
+  driver: 'sqlite',
   database: '/path/to/database.sqlite', // or ':memory:'
 });
```

`dialect: 'sqlite'` keeps working in place of `driver`, since both adapters serve that dialect; with
`@sqb/sqljs` uninstalled it resolves to `@sqb/sqlite`.

With `@sqb/migrator`, `SqljsMigrationAdapter` becomes `SqliteMigrationAdapter`.

## What to check

- **A date column now reads as a `Date`, not a string.** This is the point of the move, and it is a
  behaviour change in your code: anything that treated the value as text (`value.startsWith(...)`,
  a string comparison, passing it straight into JSON) needs to handle a `Date`. A `Date` in SQB is
  a wall time in the process's zone.
- **Node.js 22.5 or later**, or Bun. `@sqb/sqljs` ran on Node.js 22.

## If you run in a browser

`@sqb/sqlite` is not a replacement there: neither `node:sqlite` nor `bun:sqlite` exists in a
browser, and that is the one thing `sql.js` could do that it cannot. If this is you, say so on
[the issue tracker](https://github.com/panates/sqb/issues) before 7.0.0 — the removal assumes
nobody is relying on it.
