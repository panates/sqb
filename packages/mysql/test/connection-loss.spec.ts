import '@sqb/mysql';
import { initConnectionLossTests } from '../../connect/test/_support/connection-loss-tests.js';

describe('mysql:connection loss', () => {
  const env = process.env;
  initConnectionLossTests({
    config: {
      dialect: 'mysql',
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT ? parseInt(env.MYSQL_PORT, 10) : undefined,
      user: env.MYSQL_USER || 'root',
      password: env.MYSQL_PASSWORD,
    },
    sessionIdSql: 'select connection_id()',
    killSql: id => `kill ${id}`,
    pingSql: 'select 1',
    longSql: `select repeat('x', 100000) a union all select sleep(20)`,
    isLost: driver => driver.connection.stream.destroyed,
    idleTimeoutSql: 'set session wait_timeout = 1',
  });
});
