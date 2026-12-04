
<p align="center">
  <img src="https://sqb.panates.com/img/github-hero.webp" width="1280" alt="SQB" />
</p>

# @sqb/sqlite

SQB adapter for Node.js and Bun's native SQLite drivers.

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

## About SQB

SQB is an extensible, multi-dialect SQL query builder and Database connection wrapper for NodeJS.

## About @sqb/sqlite

This package is a SQB `Adapter` for SQLite that uses the runtime's own native SQLite
bindings instead of a WASM build:

- [`node:sqlite`](https://nodejs.org/api/sqlite.html) when running under Node.js (>= 22.5)
- [`bun:sqlite`](https://bun.sh/docs/api/sqlite) when running under Bun

The correct driver is picked automatically at runtime — no configuration needed. Neither
needs a native build step, since the runtime ships SQLite itself.

[`@sqb/sqljs`](../sqljs), the `sql.js` WASM adapter, is deprecated and will be removed in
SQB 7.0.0; this package replaces it. The two share the same
[`@sqb/sqlite-dialect`](../sqlite-dialect) SQL serialization rules, so queries behave
identically, but only `sql.js` runs in a browser — see
[MIGRATION-sqljs-to-sqlite.md](https://github.com/panates/sqb/blob/main/docs/MIGRATION-sqljs-to-sqlite.md).

## Installation

```bash
$ npm install @sqb/sqlite --save
```

## Usage

```ts
import '@sqb/sqlite';
import { SqbClient } from '@sqb/connect';

const client = new SqbClient({
  driver: 'sqlite',
  database: '/path/to/database.db', // or ':memory:' (optionally suffixed, e.g. ':memory:test1')
});
```

## Node Compatibility

- node >= 22.5 (for `node:sqlite`), or any recent Bun version (for `bun:sqlite`)

### License

SQB is available under the [BSD 3-Clause](https://github.com/panates/sqb/blob/main/LICENSE) license.

[npm-image]: https://img.shields.io/npm/v/@sqb/sqlite.svg
[npm-url]: https://npmjs.org/package/@sqb/sqlite
[downloads-image]: https://img.shields.io/npm/dm/@sqb/sqlite.svg
[downloads-url]: https://npmjs.org/package/@sqb/sqlite
[ci-test-image]: https://github.com/panates/sqb/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/sqb/actions/workflows/test.yml
[coveralls-image]: https://coveralls.io/repos/github/panates/sqb/badge.svg?branch=main
[coveralls-url]: https://coveralls.io/github/panates/sqb?branch=main
