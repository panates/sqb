import { type DynamicModule, Module } from '@nestjs/common';
import type {
  SqbModuleAsyncOptions,
  SqbModuleOptions,
} from './sqb.interface.js';
import { SqbCoreModule } from './sqb-core.module.js';

/**
 * The NestJS module of `@sqb/nestjs`. It registers an `@sqb/connect`
 * `SqbClient` as a provider, tests the connection on application bootstrap
 * (unless `lazyConnect` is set) and closes the client on shutdown.
 *
 * The providers are global: after you import the module once, any module
 * can inject the client.
 */
@Module({})
export class SqbModule {
  /**
   * Registers the module with connection options given as a value. Connection
   * options can also come from environment variables (see
   * {@link SqbModuleOptions.envPrefix}).
   *
   * @param options - The module options. `useValue` holds the connection
   *   options.
   * @returns The dynamic module to put in `imports`.
   *
   * @example
   * ```ts
   * import '@sqb/postgres';
   * import { Module } from '@nestjs/common';
   * import { SqbModule } from '@sqb/nestjs';
   *
   * @Module({
   *   imports: [
   *     SqbModule.forRoot({
   *       useValue: { dialect: 'postgres', host: 'localhost', database: 'mydb' },
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRoot(options?: SqbModuleOptions): DynamicModule {
    return {
      module: SqbModule,
      imports: [SqbCoreModule.forRoot(options)],
    };
  }

  /**
   * Registers the module with connection options returned by a factory.
   * Connection options can also come from environment variables (see
   * {@link SqbModuleOptions.envPrefix}).
   *
   * @param options - The module options. `useFactory` is required.
   * @returns The dynamic module to put in `imports`.
   * @throws AssertionError If `options.useFactory` is not given.
   *
   * @example
   * ```ts
   * import '@sqb/postgres';
   * import { Module } from '@nestjs/common';
   * import { ConfigModule, ConfigService } from '@nestjs/config';
   * import { SqbModule } from '@sqb/nestjs';
   *
   * @Module({
   *   imports: [
   *     SqbModule.forRootAsync({
   *       imports: [ConfigModule],
   *       inject: [ConfigService],
   *       useFactory: (config: ConfigService) => ({
   *         dialect: 'postgres',
   *         host: config.get('DB_HOST'),
   *         database: config.get('DB_NAME'),
   *       }),
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRootAsync(options: SqbModuleAsyncOptions): DynamicModule {
    return {
      module: SqbModule,
      imports: [SqbCoreModule.forRootAsync(options)],
    };
  }
}
