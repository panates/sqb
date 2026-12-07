
<p align="center">
  <img src="https://sqb.panates.com/img/github-hero.webp" width="1280" alt="SQB" />
</p>

# SQB

SQB is a TypeScript database framework for Node.js: a query builder, connection pooling, an ORM and migrations for PostgreSQL, MySQL, MariaDB, SQL Server, Oracle and SQLite.

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

[📖 Documentation](https://www.sqbjs.org/docs/intro) · [🚀 Getting Started](https://www.sqbjs.org/docs/getting-started/installation) · [📦 Packages](#packages) · [💬 Issues](https://github.com/panates/sqb/issues)

## About

SQB gives you a query builder, connection pooling, an ORM and migrations as one TypeScript
toolkit. Queries are plain objects that SQB turns into the right SQL for the database you
connect to, so the same code runs on every supported database.

## Quick start

Install the query builder, the connection layer and one database adapter:

```bash
npm install @sqb/builder @sqb/connect @sqb/postgres
```

```ts
import '@sqb/postgres';
import { Eq, Select } from '@sqb/builder';
import { SqbClient } from '@sqb/connect';

const client = new SqbClient({ dialect: 'postgres', host: 'localhost', database: 'mydb' });

const result = await client.execute(
  Select('id', 'given_name').from('customers').where(Eq('active', true)).limit(10),
);
console.log(result.rows);
```

To read and write typed entities through repositories instead, see the
[ORM guide](https://www.sqbjs.org/docs/orm/overview). The full documentation is at
[sqbjs.org](https://www.sqbjs.org/docs/intro).

## Packages

Most projects need `@sqb/builder`, `@sqb/connect` and one database adapter.

| Package                                        | Description                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------------- |
| [`@sqb/builder`](packages/builder)             | The query builder: SQL statements as objects, serialized for any dialect.      |
| [`@sqb/connect`](packages/connect)             | Connection pooling, transactions, cursors and the ORM (entities, repositories). |
| [`@sqb/migrator`](packages/migrator)           | A versioned schema and data migration runner.                                 |
| [`@sqb/nestjs`](packages/nestjs)               | A NestJS module that provides an `@sqb/connect` client.                       |
| [`@sqb/adapter-tests`](packages/adapter-tests) | The conformance test suite every adapter runs.                                |

| Database                     | Adapter                              | Driver                                                       |
| ---------------------------- | ------------------------------------ | ------------------------------------------------------------ |
| PostgreSQL                   | [`@sqb/postgres`](packages/postgres) | [`postgrejs`](https://github.com/panates/postgrejs)          |
| MySQL                        | [`@sqb/mysql`](packages/mysql)       | [`mysql2`](https://github.com/sidorares/node-mysql2)         |
| MariaDB                      | [`@sqb/mariadb`](packages/mariadb)   | [`mariadb`](https://github.com/mariadb-corporation/mariadb-connector-nodejs) |
| Microsoft SQL Server         | [`@sqb/mssql`](packages/mssql)       | [`mssql`](https://github.com/tediousjs/node-mssql)           |
| Oracle Database              | [`@sqb/oracle`](packages/oracle)     | [`oracledb`](https://github.com/oracle/node-oracledb)        |
| SQLite                       | [`@sqb/sqlite`](packages/sqlite)     | `node:sqlite` / `bun:sqlite`                                 |
| SQLite (WebAssembly)         | [`@sqb/sqljs`](packages/sqljs) — deprecated, last published 6.8.0, removed in 7.0.0 | [`sql.js`](https://github.com/sql-js/sql.js)                 |

Each adapter loads its `-dialect` package, which holds that database's SQL syntax. Depend on a
`-dialect` package directly only to generate SQL without connecting.

## Node.js compatibility

Node.js 22 or later. `@sqb/sqlite` needs Node.js 22.5 or later, the first release with
`node:sqlite`.

## Issues

Report bugs and discuss features on the [GitHub issues](https://github.com/panates/sqb/issues)
page.

## License

SQB is available under the [BSD 3-Clause](LICENSE) license.

[npm-image]: https://img.shields.io/npm/v/@sqb/builder.svg
[npm-url]: https://npmjs.org/package/@sqb/builder
[downloads-image]: https://img.shields.io/npm/dm/@sqb/builder.svg
[downloads-url]: https://npmjs.org/package/@sqb/builder
[ci-test-image]: https://github.com/panates/sqb/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/sqb/actions/workflows/test.yml
[coveralls-image]: https://coveralls.io/repos/github/panates/sqb/badge.svg?branch=main
[coveralls-url]: https://coveralls.io/github/panates/sqb?branch=main
