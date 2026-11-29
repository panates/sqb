
<p align="center">
  <img src="https://sqb.panates.com/img/github-hero.webp" width="1280" alt="SQB" />
</p>

# @sqb/connect

Multi-dialect database connection framework written with TypeScript.

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

## About SQB

SQB is an extensible, multi-dialect SQL query builder and Database connection wrapper for NodeJS.

## About @sqb/connect

`@sqb/connect` is the driver-agnostic connection and ORM layer built on top of
[`@sqb/builder`](../builder). It provides:

- **`SqbClient`** — manages a connection pool for a given `Adapter` (the actual database driver
  package, e.g. [`@sqb/postgres`](../postgres) or [`@sqb/mysql`](../mysql)), and runs queries or
  callbacks against acquired connections.
- **`SqbConnection`** — wraps a single live connection: executes generated queries, streams or
  fetches cursors, and manages transactions (`startTransaction`/`commit`/`rollback`, with
  savepoint support where the adapter allows it).
- **`Repository` / `@Entity`** — a full-featured ORM on top of the client: decorate a class with
  `@Entity`, `@Column`, `@PrimaryKey`, `@ForeignKey` and `@Link`, then use `find`, `findOne`,
  `create`, `update`, `delete` and their `*Many` counterparts, including eager-loaded associations
  and embedded objects.
- **`Adapter`** — the interface each driver package implements, so a new database only needs a
  connection/cursor implementation and a dialect (`SerializerExtension` from `@sqb/builder`) to
  plug into the rest of the stack.

```ts
import '@sqb/postgres';
import { SqbClient } from '@sqb/connect';

const client = new SqbClient({
  dialect: 'postgres',
  host: 'localhost',
  database: 'mydb',
});

const result = await client.execute('select * from customers where id = $1', {
  params: [1],
});
```

## Main goals

- Single code base for any sql based database
- Powerful and simplified query coding scheme
- Fast applications with low memory requirements
- Let applications work with large data tables efficiently
- Support latest JavaScript language standards
- Lightweight and extensible framework.

You can report bugs and discuss features on the [GitHub issues](https://github.com/panates/sqb/issues) page

Thanks to all of the great [contributions](https://github.com/panates/sqb/graphs/contributors) to the project.

You may want to check detailed [DOCUMENTATION](https://sqbjs.github.io/sqb/)

## Installation

```bash
$ npm install @sqb/connect --save
```

## Node Compatibility

- Node.js 22 or later.

### License

SQB is available under the [BSD 3-Clause](https://github.com/panates/sqb/blob/main/LICENSE) license.

[npm-image]: https://img.shields.io/npm/v/@sqb/connect.svg
[npm-url]: https://npmjs.org/package/@sqb/connect
[downloads-image]: https://img.shields.io/npm/dm/@sqb/connect.svg
[downloads-url]: https://npmjs.org/package/@sqb/connect
[ci-test-image]: https://github.com/panates/sqb/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/sqb/actions/workflows/test.yml
[coveralls-image]: https://coveralls.io/repos/github/panates/sqb/badge.svg?branch=main
[coveralls-url]: https://coveralls.io/github/panates/sqb?branch=main
