
<p align="center">
  <img src="https://sqb.panates.com/img/github-hero.webp" width="1280" alt="SQB" />
</p>

# @sqb/sqljs

SQB adapter for the sql.js driver. **Deprecated — use
[`@sqb/sqlite`](https://github.com/panates/sqb/tree/main/packages/sqlite).**

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

> [!WARNING]
> **This package is deprecated and will be removed in SQB 7.0.0, and 6.8.0 is
> the last version published to npm.** It stays in the repository, where its
> tests keep running against the current `@sqb/builder` and `@sqb/connect`, but
> a release no longer publishes it and no further fix reaches npm - see
> [the decision](https://github.com/panates/sqb/blob/main/docs/decisions/sqljs-no-longer-published.md).
> Move to [`@sqb/sqlite`](https://github.com/panates/sqb/tree/main/packages/sqlite),
> which speaks the same SQL through the same
> [`@sqb/sqlite-dialect`](https://github.com/panates/sqb/tree/main/packages/sqlite-dialect) —
> see
> [MIGRATION-sqljs-to-sqlite.md](https://github.com/panates/sqb/blob/main/docs/MIGRATION-sqljs-to-sqlite.md).
>
> Why: `sql.js` reports no declared type for a result column, so this adapter
> cannot tell a date column from a text one and hands a date back as the text
> SQLite stored, where every other adapter returns a `Date`. `@sqb/sqlite`
> runs on the SQLite that Node.js 22.5 and Bun ship themselves, so the
> no-native-build reason this package existed for is gone on both.
>
> It is **not** a drop-in replacement in a browser: `node:sqlite` and
> `bun:sqlite` do not exist there. If you run SQB on WebAssembly outside
> Node.js or Bun, say so on
> [the issue tracker](https://github.com/panates/sqb/issues) before 7.0.0.

## About SQB

SQB is an extensible, multi-dialect SQL query builder and Database connection wrapper for NodeJS.

## About @sqb/sqljs

This package is a SQB `Adapter` for SQLite backed by [`sql.js`](https://github.com/sql-js/sql.js),
a WebAssembly build of SQLite. Unlike [`@sqb/sqlite`](../sqlite), it needs no native bindings or a
runtime-provided SQLite module, so it runs anywhere WebAssembly does — including the browser.

Pass a file path as `database` to load (and keep in sync with) an on-disk `.sqlite` file, or
`:memory:` (optionally suffixed, e.g. `:memory:test1`) for a purely in-memory database. Databases
opened with the same name are reference-counted and shared across connections rather than reopened.
It shares its SQL serialization rules with `@sqb/sqlite` via [`@sqb/sqlite-dialect`](../sqlite-dialect).

## Installation

```bash
$ npm install @sqb/sqljs --save
```

## Usage

```ts
import '@sqb/sqljs';
import { SqbClient } from '@sqb/connect';

const client = new SqbClient({
  driver: 'sqljs',
  database: '/path/to/database.sqlite', // or ':memory:'
});
```

## Node Compatibility

- Node.js 22 or later.

### License

SQB is available under the [BSD 3-Clause](https://github.com/panates/sqb/blob/main/LICENSE) license.

[npm-image]: https://img.shields.io/npm/v/@sqb/sqljs.svg
[npm-url]: https://npmjs.org/package/@sqb/sqljs
[downloads-image]: https://img.shields.io/npm/dm/@sqb/sqljs.svg
[downloads-url]: https://npmjs.org/package/@sqb/sqljs
[ci-test-image]: https://github.com/panates/sqb/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/sqb/actions/workflows/test.yml
[coveralls-image]: https://coveralls.io/repos/github/panates/sqb/badge.svg?branch=main
[coveralls-url]: https://coveralls.io/github/panates/sqb?branch=main
