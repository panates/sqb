import '@sqb/mariadb';
import { initConnectionLossTests } from '../../connect/test/_support/connection-loss-tests.js';

describe('mariadb:connection loss', () => {
  const env = process.env;
  initConnectionLossTests({
    config: {
      dialect: 'mariadb',
      host: env.MARIADB_HOST,
      port: env.MARIADB_PORT ? parseInt(env.MARIADB_PORT, 10) : 3307,
      user: env.MARIADB_USER || 'root',
      password: env.MARIADB_PASSWORD,
    },
    sessionIdSql: 'select connection_id()',
    killSql: id => `kill ${id}`,
    pingSql: 'select 1',
    longSql: `select repeat('x', 100000) a union all select sleep(20)`,
    isLost: driver => !driver.isValid(),
    idleTimeoutSql: 'set session wait_timeout = 1',
  });
});
