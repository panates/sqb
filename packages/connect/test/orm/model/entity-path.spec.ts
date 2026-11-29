import type { EntityPath, EntitySortField, Repository } from '@sqb/connect';
import { expect } from 'expect';
import type { Country } from '../../_support/country.entity.js';
import type { Customer } from '../../_support/customer.entity.js';

/*
 * These checks run in the type checker (`tsc -p tsconfig-test.json`), not
 * in mocha: a wrong path below is a compile error, and each
 * `@ts-expect-error` line fails the build when its error goes away.
 */

describe('connect:EntityPath', () => {
  it('should accept property names and paths into embedded objects and links', () => {
    const paths: EntityPath<Customer>[] = [
      'givenName',
      'address',
      'address.city',
      'name.given',
      'country',
      'country.name',
      'country.continent.code',
      'tags.color',
    ];
    expect(paths.length).toBeGreaterThan(0);
  });

  it('should reject unknown fields and methods', () => {
    // @ts-expect-error unknown property
    const a: EntityPath<Customer> = 'nope';
    // @ts-expect-error unknown property of a link target
    const b: EntityPath<Customer> = 'country.nope';
    // @ts-expect-error database field name, not the property name
    const c: EntityPath<Customer> = 'given_name';
    // @ts-expect-error method of BaseEntity
    const d: EntityPath<Customer> = 'destroy';
    // @ts-expect-error no paths below a scalar column
    const e: EntityPath<Customer> = 'givenName.length';
    expect([a, b, c, d, e]).toBeDefined();
  });

  it('should stop after four segments on cyclic links', () => {
    const ok: EntityPath<Country> = 'customers.country.customers.givenName';
    // @ts-expect-error fifth segment
    const tooDeep: EntityPath<Country> =
      'customers.country.customers.country.name';
    expect([ok, tooDeep]).toBeDefined();
  });

  it('should take a sign prefix on sort fields and still accept any string', () => {
    const sort: EntitySortField<Customer>[] = [
      '-givenName',
      '+country.name',
      'city',
      runtimeString(),
    ];
    expect(sort.length).toBe(4);
  });

  it('should keep option types without a type argument loose', () => {
    const options: Repository.FindManyOptions = {
      projection: ['anything', '-else'],
      sort: [runtimeString()],
    };
    const typed: Repository.FindManyOptions<Customer> = options;
    expect(typed).toBe(options);
  });
});

function runtimeString(): string {
  return 'id';
}
