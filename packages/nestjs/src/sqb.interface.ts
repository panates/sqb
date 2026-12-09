import type { InjectionToken, LoggerService } from '@nestjs/common';
import type { ModuleMetadata } from '@nestjs/common/interfaces/index.js';
import type { ClientConfiguration } from '@sqb/connect';

/**
 * The connection options of `@sqb/nestjs`: a `@sqb/connect`
 * {@link ClientConfiguration} with two NestJS-specific options.
 *
 * Options can also come from environment variables, such as `SQB_HOST` or
 * `SQB_POOL_MAX`. See {@link SqbModuleOptions.envPrefix}.
 */
export interface SqbClientConnectionOptions extends ClientConfiguration {
  /**
   * How long, in milliseconds, to wait on application shutdown for
   * connections in use to be released before they are terminated. If not
   * set, shutdown waits until all connections are released.
   */
  shutdownWaitMs?: number;

  /**
   * If `true`, the module does not connect on application bootstrap; the
   * pool connects on first use. If `false` (the default), the module tests
   * the connection on bootstrap, and application startup fails when the
   * database cannot be reached.
   */
  lazyConnect?: boolean;
}

/** Options common to {@link SqbModuleOptions} and {@link SqbModuleAsyncOptions}. */
interface BaseModuleOptions {
  /**
   * The injection token of the `SqbClient` provider. Defaults to the
   * `SqbClient` class, so you can inject the client by type. Use a custom
   * token (for example a string) to register more than one connection.
   */
  token?: InjectionToken;
  /**
   * The prefix of the environment variables that connection options are
   * read from, for example `SQB_HOST`, `SQB_PORT`, `SQB_DATABASE`,
   * `SQB_USER`, `SQB_PASSWORD` or `SQB_POOL_MAX`. Defaults to `'SQB_'`.
   */
  envPrefix?: string;
  /**
   * The logger for connection messages: a NestJS `LoggerService`
   * instance, or a string, which creates a NestJS `Logger` with that string
   * as its context. Defaults to a NestJS `Logger` with the context `'SQB'`.
   */
  logger?: LoggerService | string;
  /**
   * Has no effect. The providers of the module are always global, so you
   * can inject the `SqbClient` in any module without importing `SqbModule`
   * again.
   */
  global?: boolean;
}

/** Options for {@link SqbModule.forRoot}, which takes the connection options as a value. */
export interface SqbModuleOptions extends BaseModuleOptions {
  /** The connection options of the `SqbClient`. */
  useValue?: SqbClientConnectionOptions;
}

/**
 * Options for {@link SqbModule.forRootAsync}, which gets the connection
 * options from a factory, for example to read them from a NestJS
 * `ConfigService`.
 */
export interface SqbModuleAsyncOptions
  extends BaseModuleOptions, Partial<Pick<ModuleMetadata, 'imports'>> {
  /** The providers to pass to `useFactory` as arguments, in order. */
  inject?: any[];
  /**
   * Returns the connection options, or a promise of them. It gets the
   * providers listed in `inject`. Required: {@link SqbModule.forRootAsync}
   * throws without it.
   */
  useFactory?: (
    ...args: any[]
  ) => Promise<SqbClientConnectionOptions> | SqbClientConnectionOptions;
}
