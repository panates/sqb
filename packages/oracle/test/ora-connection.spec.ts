import type { QueryRequest } from '@sqb/connect';
import { expect } from 'expect';
import type oracledb from 'oracledb';
import { OraAdapter } from '../src/ora-adapter.js';
import { OraConnection } from '../src/ora-connection.js';
import { createTestSchema, dbConfig } from './_support/create-db.js';

describe('oracle:OraConnection', () => {
  describe('serverVersion', () => {
    it('should read serverVersion from oracleServerVersionString, not the encoded oracleServerVersion number', () => {
      // oracleServerVersion (e.g. 1102000400 for 11.2.0.4.0) is a single
      // encoded number, not a dotted string - @sqb/oracle-dialect's
      // pagination logic parses `dialectVersion.split('.')[0]`, so using
      // the raw encoded number here would make every Oracle server (whose
      // encoded number is always >= 12) look like 12c+ regardless of its
      // real version, silently breaking pre-12c OFFSET/FETCH emulation.
      const fakeConn = {
        oracleServerVersion: 1102000400,
        oracleServerVersionString: '11.2.0.4.0',
      } as unknown as oracledb.Connection;

      const connection = new OraConnection(fakeConn, 'sid-1');
      expect(connection.serverVersion).toBe('11.2.0.4.0');

      const request = {} as QueryRequest;
      connection.onGenerateQuery(request);
      expect(request.dialectVersion).toBe('11.2.0.4.0');
    });
  });

  describe('with a database', () => {
    const adapter = new OraAdapter();
    let conn: OraConnection;

    before(async () => {
      if (process.env.SKIP_CREATE_DB !== 'true') await createTestSchema();
      conn = (await adapter.connect(dbConfig)) as OraConnection;
    });

    after(async () => {
      await conn?.close();
    });

    it('should report the JS type of each fetched column', async () => {
      const r = await conn.execute({
        sql:
          "select 1 n, 'a' s, sysdate d, rowid r, cast(null as raw(8)) b " +
          'from dual',
        autoCommit: true,
      });
      expect(r.fields!.map(f => [f.fieldName, f.jsType])).toStrictEqual([
        ['N', 'number'],
        ['S', 'string'],
        ['D', 'Date'],
        ['R', 'string'],
        ['B', 'Buffer'],
      ]);
    });

    it('should read back an UPDATE ... RETURNING row when the WHERE starts on a new line', async () => {
      await conn.execute({
        sql:
          "begin execute immediate 'drop table sqb_upd_ret'; " +
          'exception when others then null; end;',
        autoCommit: true,
      });
      await conn.execute({
        sql: 'create table sqb_upd_ret (id number primary key, v varchar2(10))',
        autoCommit: true,
      });
      try {
        await conn.execute({
          sql: "insert into sqb_upd_ret select 1, 'a' from dual union all select 2, 'b' from dual",
          autoCommit: true,
        });
        const r = await conn.execute({
          sql: "UPDATE sqb_upd_ret set v = 'z'\nWHERE\n  id = 2",
          autoCommit: true,
          objectRows: true,
          returningFields: [{ field: 'id' }, { field: 'v' }],
        });
        expect(r.rowsAffected).toStrictEqual(1);
        expect(r.rows).toStrictEqual([{ ID: 2, V: 'z' }]);
      } finally {
        await conn.execute({ sql: 'drop table sqb_upd_ret', autoCommit: true });
      }
    });
  });
});
