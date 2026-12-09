import '@sqb/postgres';
import { Logger, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SqbClient } from '@sqb/connect';
import { expect } from 'expect';
import { getSqbConfig } from '../src/get-sqb-config.js';
import { SQB_CONNECTION_OPTIONS } from '../src/sqb.constants.js';
import type { SqbClientConnectionOptions } from '../src/sqb.interface.js';
import { SqbModule } from '../src/sqb.module.js';
import { SqbCoreModule } from '../src/sqb-core.module.js';

const CONFIG = 'SQB_TEST_CONFIG';

/** A module that is not global, so its exports are visible only where it is imported. */
@Module({
  providers: [{ provide: CONFIG, useValue: { database: 'from-config' } }],
  exports: [CONFIG],
})
class ConfigModule {}

describe('nestjs:Sqb-Nestjs (module options)', () => {
  it('should create a Logger from a string logger option', () => {
    const dynamicModule = SqbCoreModule.forRoot({
      logger: 'MyContext',
      useValue: { dialect: 'postgres' },
    });
    const provider: any = dynamicModule.providers!.find(
      (p: any) => p.provide === Logger,
    );
    expect(provider.useValue).toBeInstanceOf(Logger);
    expect(provider.useValue.context).toStrictEqual('MyContext');
  });

  it('should pass imports of forRootAsync into the module', async () => {
    const module = await Test.createTestingModule({
      imports: [
        SqbModule.forRootAsync({
          imports: [ConfigModule],
          inject: [CONFIG],
          useFactory: (config: { database: string }) => ({
            dialect: 'postgres',
            database: config.database,
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    try {
      const options = module.get<SqbClientConnectionOptions>(
        SQB_CONNECTION_OPTIONS,
      );
      expect(options.database).toStrictEqual('from-config');
      expect(module.get(SqbClient)).toBeInstanceOf(SqbClient);
    } finally {
      await module.close();
    }
  });

  describe('getSqbConfig', () => {
    const prefix = 'SQBTEST_';
    const env: Record<string, string> = {
      SQBTEST_HOST: 'env-host',
      SQBTEST_PORT: '5432',
      SQBTEST_POOL_MAX: '5',
      SQBTEST_POOL_FIFO: 'true',
      SQBTEST_POOL_VALIDATION: 'true',
    };

    beforeEach(() => Object.assign(process.env, env));
    afterEach(() => {
      for (const k of Object.keys(env)) delete process.env[k];
    });

    it('should keep explicit falsy options over environment variables', () => {
      const options = getSqbConfig(
        { port: 0, pool: { max: 0, fifo: false, validation: false } },
        prefix,
      );
      expect(options.port).toStrictEqual(0);
      expect(options.pool!.max).toStrictEqual(0);
      expect(options.pool!.fifo).toStrictEqual(false);
      expect(options.pool!.validation).toStrictEqual(false);
    });

    it('should fill options that are not set from environment variables', () => {
      const options = getSqbConfig({}, prefix);
      expect(options.host).toStrictEqual('env-host');
      expect(options.port).toStrictEqual(5432);
      expect(options.pool!.max).toStrictEqual(5);
      expect(options.pool!.fifo).toStrictEqual(true);
    });
  });
});
