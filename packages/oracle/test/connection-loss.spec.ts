import '@sqb/oracle';
import { initConnectionLossTests } from '../../connect/test/_support/connection-loss-tests.js';
import { dbConfig } from './_support/create-db.js';

describe('oracle:connection loss', () => {
  initConnectionLossTests({
    config: { ...dbConfig, schema: undefined },
    sessionIdSql: `select sid || ',' || serial# from v$session where sid = sys_context('userenv', 'sid')`,
    killSql: id => `alter system kill session '${id}' immediate`,
    pingSql: 'select 1 from dual',
    longSql: 'select level from dual connect by level <= 1000000',
    isLost: driver => !driver.isHealthy(),
  });
});
