import '@sqb/postgres';
import { ConnectionState } from 'postgrejs';
import { initConnectionLossTests } from '../../connect/test/_support/connection-loss-tests.js';

describe('postgres:connection loss', () => {
  const env = process.env;
  initConnectionLossTests({
    config: {
      dialect: 'postgres',
      host: env.PGHOST,
      port: parseInt(env.PGPORT || '0', 10) || undefined,
      database: env.PGDATABASE,
      user: env.PGUSER,
      password: env.PGPASSWORD,
    },
    sessionIdSql: 'select pg_backend_pid()',
    killSql: id => `select pg_terminate_backend(${id})`,
    pingSql: 'select 1',
    longSql: 'select generate_series(1, 5000000)',
    isLost: driver => driver.state === ConnectionState.CLOSED,
  });
});
