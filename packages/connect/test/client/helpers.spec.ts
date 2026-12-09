import type { Adapter, ArrayRowset, ObjectRowset } from '@sqb/connect';
import { expect } from 'expect';
import {
  applyNamingStrategy,
  normalizeRowsToArrayRows,
  normalizeRowsToObjectRows,
  wrapAdapterFields,
} from '../../src/client/helpers.js';

describe('connect:Helpers', () => {
  const arrayRows: ArrayRowset = [
    ['a', 'b', null],
    ['c', 'd', null],
  ];
  const objectRows: ObjectRowset = [
    { field_name1: 'a', field_name2: 'b', field_name3: null },
    { field_name1: 'c', field_name2: 'd', field_name3: null },
  ];

  const adapterFields = [
    { fieldName: 'field_name1' },
    { fieldName: 'field_name2' },
    { fieldName: 'field_name3' },
  ] as Adapter.Field[];

  describe('connect:applyNamingStrategy', () => {
    it('should return given value as lowercase', () => {
      expect(applyNamingStrategy('hello_world', 'lowercase')).toStrictEqual(
        'hello_world',
      );
      // @ts-ignore
      expect(applyNamingStrategy('Hello_World', 'LowerCase')).toStrictEqual(
        'hello_world',
      );
    });

    it('should return given value as uppercase', () => {
      expect(applyNamingStrategy('hello_world', 'uppercase')).toStrictEqual(
        'HELLO_WORLD',
      );
      // @ts-ignore
      expect(applyNamingStrategy('Hello_World', 'UpperCase')).toStrictEqual(
        'HELLO_WORLD',
      );
    });

    it('should return given value as camelcase', () => {
      expect(applyNamingStrategy('helloWorld', 'camelcase')).toStrictEqual(
        'helloWorld',
      );
      expect(applyNamingStrategy('HELLO_WORLD', 'camelcase')).toStrictEqual(
        'helloWorld',
      );
      expect(applyNamingStrategy('hello_world', 'camelcase')).toStrictEqual(
        'helloWorld',
      );
      expect(applyNamingStrategy('Hello_World', 'camelcase')).toStrictEqual(
        'helloWorld',
      );
    });

    it('should return given value as pascalcase', () => {
      expect(applyNamingStrategy('helloWorld', 'pascalcase')).toStrictEqual(
        'HelloWorld',
      );
      expect(applyNamingStrategy('HELLO_WORLD', 'pascalcase')).toStrictEqual(
        'HelloWorld',
      );
      expect(applyNamingStrategy('hello_world', 'pascalcase')).toStrictEqual(
        'HelloWorld',
      );
      expect(applyNamingStrategy('Hello_World', 'pascalcase')).toStrictEqual(
        'HelloWorld',
      );
    });

    it('should use custom function', () => {
      expect(
        applyNamingStrategy('hello_world', x => x.toUpperCase()),
      ).toStrictEqual('HELLO_WORLD');
    });

    it('should do nothing if no strategy given', () => {
      expect(applyNamingStrategy('hello_world', undefined)).toStrictEqual(
        'hello_world',
      );
    });
  });

  describe('connect:normalizeFieldMap', () => {
    it('should convert Adapter.Field[] to FieldInfoMap', () => {
      const fields = wrapAdapterFields(adapterFields);
      expect(!Array.isArray(fields)).toBeTruthy();
      expect(fields.get('field_name1')).toBeDefined();
      expect(fields.get('field_name1').name).toStrictEqual('field_name1');
      expect(fields.get('field_name1').index).toStrictEqual(0);
      expect(fields.get(0).name).toStrictEqual('field_name1');
      expect(fields.get(0).index).toStrictEqual(0);
    });

    it('should apply naming strategy', () => {
      const fields = wrapAdapterFields(adapterFields, 'camelcase');
      expect(!Array.isArray(fields)).toBeTruthy();
      expect(fields.get('fieldName1')).toBeDefined();
      expect(fields.get('fieldName1').fieldName).toStrictEqual('field_name1');
    });
  });

  describe('connect:normalizeRowsToObjectRows', () => {
    it('should convert array rows to object rows', () => {
      const fields = wrapAdapterFields(adapterFields);
      const rows = normalizeRowsToObjectRows(fields, 'array', arrayRows as any);
      expect(Array.isArray(rows)).toBeTruthy();
      expect(rows.length).toStrictEqual(arrayRows.length);
      expect(!Array.isArray(rows[0])).toBeTruthy();
      expect(rows[0].field_name1).toBeDefined();
      expect(rows[0].field_name1).toStrictEqual('a');
      expect(rows[0].field_name2).toStrictEqual('b');
      expect(rows[0].field_name3).toStrictEqual(null);
    });

    it('should keep object rows', () => {
      const fields = wrapAdapterFields(adapterFields);
      const rows = normalizeRowsToObjectRows(fields, 'object', objectRows);
      expect(Array.isArray(rows)).toBeTruthy();
      expect(rows.length).toStrictEqual(objectRows.length);
      expect(!Array.isArray(rows[0])).toBeTruthy();
      expect(rows[0].field_name1).toBeDefined();
      expect(rows[0].field_name1).toStrictEqual('a');
      expect(rows[0].field_name2).toStrictEqual('b');
      expect(rows[0].field_name3).toStrictEqual(null);
    });

    it('should apply naming strategy to fields in rows (object rows source)', () => {
      const fields = wrapAdapterFields(adapterFields, 'camelcase');
      const rows = normalizeRowsToObjectRows(fields, 'object', objectRows);
      expect(Array.isArray(rows)).toBeTruthy();
      expect(rows.length).toStrictEqual(arrayRows.length);
      expect(!Array.isArray(rows[0])).toBeTruthy();
      expect(rows[0].fieldName1).toBeDefined();
      expect(rows[0].fieldName1).toStrictEqual('a');
      expect(rows[0].fieldName2).toStrictEqual('b');
      expect(rows[0].fieldName3).toStrictEqual(null);
    });

    it('should apply naming strategy to fields in rows (array rows source)', () => {
      const fields = wrapAdapterFields(adapterFields, 'camelcase');
      const rows = normalizeRowsToObjectRows(fields, 'array', arrayRows as any);
      expect(Array.isArray(rows)).toBeTruthy();
      expect(rows.length).toStrictEqual(arrayRows.length);
      expect(!Array.isArray(rows[0])).toBeTruthy();
      expect(rows[0].fieldName1).toBeDefined();
      expect(rows[0].fieldName1).toStrictEqual('a');
      expect(rows[0].fieldName2).toStrictEqual('b');
      expect(rows[0].fieldName3).toStrictEqual(null);
    });

    it('should remove null field values ignoreNulls == true', () => {
      const fields = wrapAdapterFields(adapterFields, 'camelcase');
      const rows = normalizeRowsToObjectRows(fields, 'object', objectRows, {
        ignoreNulls: true,
      });
      expect(rows[0].fieldName1).toStrictEqual('a');
      expect(rows[0].fieldName2).toStrictEqual('b');
      expect(rows[0].fieldName3).toStrictEqual(undefined);
    });

    it('should apply value transform ', () => {
      const fields = wrapAdapterFields(adapterFields, 'camelcase');
      const rows = normalizeRowsToObjectRows(fields, 'object', objectRows, {
        transform: x => '$' + x,
      });
      expect(rows[0].fieldName1).toStrictEqual('$a');
      expect(rows[0].fieldName2).toStrictEqual('$b');
    });
  });

  describe('connect:normalizeRowsToArrayRows', () => {
    it('should convert object rows to array rows if objectRows = false', () => {
      const fields = wrapAdapterFields(adapterFields);
      const rows = normalizeRowsToArrayRows(fields, 'object', objectRows);
      expect(Array.isArray(rows)).toBeTruthy();
      expect(rows.length).toStrictEqual(objectRows.length);
      expect(Array.isArray(rows[0])).toBeTruthy();
      expect(rows[0][0]).toStrictEqual('a');
      expect(rows[0][1]).toStrictEqual('b');
      expect(rows[0][2]).toStrictEqual(null);
    });

    it('should keep to array rows if objectRows = false', () => {
      const fields = wrapAdapterFields(adapterFields);
      const rows = normalizeRowsToArrayRows(fields, 'array', arrayRows as any);
      expect(Array.isArray(rows)).toBeTruthy();
      expect(rows.length).toStrictEqual(arrayRows.length);
      expect(Array.isArray(rows[0])).toBeTruthy();
      expect(rows[0][0]).toStrictEqual('a');
      expect(rows[0][1]).toStrictEqual('b');
      expect(rows[0][2]).toStrictEqual(null);
    });
  });
  describe('connect:FieldNaming that drops a field', () => {
    const dropFirst = (name: string) =>
      name === 'field_name1' ? undefined : name.toUpperCase();
    const freshArrayRows = () => [
      ['a', 'b', null],
      ['c', 'd', null],
    ];
    const freshObjectRows = () => [
      { field_name1: 'a', field_name2: 'b', field_name3: null },
      { field_name1: 'c', field_name2: 'd', field_name3: null },
    ];

    it('should compact the field list', () => {
      const fields = wrapAdapterFields(adapterFields, dropFirst);
      expect(fields.values().map(f => [f.name, f.index])).toStrictEqual([
        ['FIELD_NAME2', 0],
        ['FIELD_NAME3', 1],
      ]);
      expect(fields.get(0).name).toStrictEqual('FIELD_NAME2');
      expect(fields.get('field_name1')).toBeUndefined();
    });

    it('should build object rows from array rows', () => {
      const fields = wrapAdapterFields(adapterFields, dropFirst);
      const rows = normalizeRowsToObjectRows(fields, 'array', freshArrayRows());
      expect(rows).toStrictEqual([
        { FIELD_NAME2: 'b', FIELD_NAME3: null },
        { FIELD_NAME2: 'd', FIELD_NAME3: null },
      ]);
    });

    it('should build object rows from object rows', () => {
      const fields = wrapAdapterFields(adapterFields, dropFirst);
      const rows = normalizeRowsToObjectRows(
        fields,
        'object',
        freshObjectRows(),
      );
      expect(rows).toStrictEqual([
        { FIELD_NAME2: 'b', FIELD_NAME3: null },
        { FIELD_NAME2: 'd', FIELD_NAME3: null },
      ]);
    });

    it('should build array rows from array rows', () => {
      const fields = wrapAdapterFields(adapterFields, dropFirst);
      const rows = normalizeRowsToArrayRows(fields, 'array', freshArrayRows());
      expect(rows).toStrictEqual([
        ['b', null],
        ['d', null],
      ]);
    });

    it('should drop the last field of object rows', () => {
      const fields = wrapAdapterFields(adapterFields, name =>
        name === 'field_name3' ? '' : name,
      );
      const rows = normalizeRowsToObjectRows(
        fields,
        'object',
        freshObjectRows(),
      );
      expect(rows[0]).toStrictEqual({ field_name1: 'a', field_name2: 'b' });
      const arrRows = normalizeRowsToArrayRows(
        fields,
        'array',
        freshArrayRows(),
      );
      expect(arrRows[0]).toStrictEqual(['a', 'b']);
    });

    it('should build array rows from object rows', () => {
      const fields = wrapAdapterFields(adapterFields, dropFirst);
      const rows = normalizeRowsToArrayRows(
        fields,
        'object',
        freshObjectRows(),
      );
      expect(rows).toStrictEqual([
        ['b', null],
        ['d', null],
      ]);
    });
  });
});
