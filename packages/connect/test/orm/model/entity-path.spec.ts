import { Eq, Param } from '@sqb/builder';
import type { EntityPath, EntitySortField, Repository } from '@sqb/connect';
import { expect } from 'expect';
import type { PartialDTO } from 'ts-gems';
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

/** Compile-time equality of two types. */
type Equals<A, B> =
  (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2
    ? true
    : false;

function assertType<T extends true>(): T | undefined {
  return undefined;
}

/** Uses a value, so a property read alone makes a statement. */
function use(value: unknown): unknown {
  return value;
}

describe('connect:ProjectedDTO', () => {
  /*
   * The function below is only type-checked, never called: it needs a
   * database. Each statement fails to compile when the narrowing breaks.
   */
  async function checks(repo: Repository<Customer>, runtime: string[]) {
    const picked = await repo.findMany({
      projection: ['givenName', 'country.name', 'tags.color'],
    });
    assertType<
      Equals<
        (typeof picked)[number],
        {
          givenName?: string;
          country?: { name?: string };
          tags?: { color?: string }[];
        }
      >
    >();
    // @ts-expect-error not in the projection
    use(picked[0].familyName);

    const omitted = await repo.findOne({ projection: '-givenName' });
    use(omitted?.familyName);
    use(omitted?.country?.continent?.code);
    // @ts-expect-error removed with "-"
    use(omitted?.givenName);

    const nested = await repo.findById(1, { projection: ['+country.name'] });
    use(nested?.familyName);
    use(nested?.country?.name);
    // @ts-expect-error the link level picks only "name"
    use(nested?.country?.code);

    const loose = await repo.findMany({ projection: runtime });
    assertType<Equals<(typeof loose)[number], PartialDTO<Customer>>>();

    const bracket = await repo.findMany({ projection: 'country(code,name)' });
    assertType<Equals<(typeof bracket)[number], PartialDTO<Customer>>>();

    const all = await repo.findMany({ limit: 1 });
    assertType<Equals<(typeof all)[number], Customer>>();
    return [loose, bracket, all];
  }

  it('should narrow the result type to the projection', () => {
    expect(checks).toBeDefined();
  });
});

describe('connect:EntityFilter', () => {
  /* Only type-checked, never called: it needs a database. */
  async function checks(repo: Repository<Customer>, runtime: object) {
    await repo.findMany({
      filter: {
        givenName: 'John',
        'id >=': 5,
        id: [1, 2],
        'id between': [1, 5],
        'birthDate <': new Date(),
        'birthDate >': '2020-01-01',
        'country.name like': 'T%',
        'tags.color': 'red',
        vip: true,
        city: null,
        countryCode: Param('code'),
        or: [{ id: 1 }, { 'id >': 10 }],
        [runtimeString()]: 'a key known only at runtime',
      },
    });
    await repo.count({ filter: [Eq('id', 1), { vip: false }] });
    await repo.findMany({ filter: { ...runtime } });

    // @ts-expect-error string for a number column
    await repo.findMany({ filter: { id: 'x' } });
    // @ts-expect-error string for a number column, with an operator
    await repo.deleteMany({ filter: { 'id >=': 'x' } });
    // @ts-expect-error string for a boolean column
    await repo.exists(1, { filter: { vip: 'yes' } });
    // @ts-expect-error number for a string column of a link target
    await repo.findOne({ filter: { 'country.name': 5 } });
    // @ts-expect-error checked inside "or" as well
    await repo.updateMany({}, { filter: { or: [{ id: 'x' }] } });
  }

  it('should check filter values against the column types', () => {
    expect(checks).toBeDefined();
  });

  it('should keep the filter loose without a type argument', () => {
    const runtime: object = { anything: 1 };
    const options: Repository.CountOptions = { filter: [runtime] };
    expect(options.filter).toBeDefined();
  });
});

describe('connect:CheckedOptions', () => {
  /* Only type-checked, never called: it needs a database. */
  async function checks(repo: Repository<Customer>, anyRepo: Repository<any>) {
    // @ts-expect-error misspelled sort field
    await repo.findMany({ sort: ['givenNmae'] });
    // @ts-expect-error misspelled projection path
    await repo.findMany({ projection: ['cuntry.name'] });
    // @ts-expect-error misspelled filter field
    await repo.count({ filter: { cuntry: 'TR' } });
    // @ts-expect-error misspelled filter field inside "or"
    await repo.deleteMany({ filter: { or: [{ id: 1 }, { idd: 2 }] } });

    await repo.findMany({
      sort: ['-givenName', runtimeString()],
      projection: ['+country', '-familyName', 'country.-code'],
      filter: { 'id>=': 1, [runtimeString()]: 1 },
    });
    await repo.findMany({ projection: 'country(code,name)' });
    await anyRepo.findMany({ sort: ['anything'], filter: { anything: 1 } });
  }

  it('should reject misspelled literal fields and keep runtime strings', () => {
    expect(checks).toBeDefined();
  });
});
