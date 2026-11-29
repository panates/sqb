
<p align="center">
  <img src="https://sqb.panates.com/img/github-hero.webp" width="1280" alt="SQB" />
</p>

# @sqb/builder

Extensible multi-dialect SQL query builder written with TypeScript.

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

## About SQB

SQB is an extensible, multi-dialect SQL query builder and Database connection wrapper for NodeJS.

## About @sqb/builder

`@sqb/builder` is the query construction and serialization core the whole SQB stack is built on.
It lets you compose `Select`, `Insert`, `Update` and `Delete` statements as plain JavaScript/
TypeScript objects — with type-checked columns, joins, conditions and parameters — and turns them
into the correct SQL text for whichever database you're targeting, without depending on any driver
or network connection itself.

Serialization is dialect-driven: each target database (Postgres, MySQL, MariaDB, Oracle, SQL
Server, SQLite, ...) is a pluggable `SerializerExtension` that can override how any part of a query
is rendered — identifier quoting, `LIMIT`/`OFFSET` syntax, boolean literals, `RETURNING` support,
and more — while everything it doesn't override falls through to sensible defaults. This is what
lets [`@sqb/connect`](../connect) and the various dialect/adapter packages share one query-building
API across every supported database.

```ts
import { Select, Eq } from '@sqb/builder';

const query = Select('id', 'given_name', 'family_name')
  .from('customers')
  .where(Eq('active', true))
  .orderBy('id')
  .limit(10);

const { sql, params } = query.generate({ dialect: 'postgres' });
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
$ npm install @sqb/builder --save
```

## Node Compatibility

- Node.js 22 or later.

### License

SQB is available under the [BSD 3-Clause](https://github.com/panates/sqb/blob/main/LICENSE) license.

[npm-image]: https://img.shields.io/npm/v/@sqb/builder.svg
[npm-url]: https://npmjs.org/package/@sqb/builder
[downloads-image]: https://img.shields.io/npm/dm/@sqb/builder.svg
[downloads-url]: https://npmjs.org/package/@sqb/builder
[ci-test-image]: https://github.com/panates/sqb/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/sqb/actions/workflows/test.yml
[coveralls-image]: https://coveralls.io/repos/github/panates/sqb/badge.svg?branch=main
[coveralls-url]: https://coveralls.io/github/panates/sqb?branch=main
