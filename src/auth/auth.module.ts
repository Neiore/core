import {
  DynamicModule,
  InjectionToken,
  Module,
  ModuleMetadata,
  OptionalFactoryDependency,
  Provider,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { NEIORE_MODULE_CONFIG } from '../common/constants';
import { NeioreModuleConfig, validateConfig } from '../config/configuration';
import { NeioreAuthService } from './auth.service';
import { AuthenticationModule } from '../authentication/authentication.module';
import { AuthorizationModule } from '../authorization/authorization.module';
import { GlobalAuthGuard } from '../authentication/guards/auth.guard';
import { GlobalAuthorizationGuard } from '../authorization/guards/authorization.guard';

/**
 * NeioreModule options
 */
export interface NeioreModuleOptions {
  /** Make the module (and its exports) available everywhere. Default true. */
  isGlobal?: boolean;
}

export interface NeioreModuleAsyncOptions extends NeioreModuleOptions {
  imports?: ModuleMetadata['imports'];
  inject?: Array<InjectionToken | OptionalFactoryDependency>;
  // `never[]` (not `unknown[]`) so that typed factories such as `(config: ConfigService) => ...` are assignable.
  useFactory: (...args: never[]) => Promise<NeioreModuleConfig> | NeioreModuleConfig;
}

const sharedProviders: Provider[] = [
  NeioreAuthService,
  // Both guards are always registered and decide at runtime from the configuration, which is what
  // makes `globalGuard` work with forRootAsync. Authentication is listed first so it runs first.
  { provide: APP_GUARD, useClass: GlobalAuthGuard },
  { provide: APP_GUARD, useClass: GlobalAuthorizationGuard },
];

const sharedExports = [
  NEIORE_MODULE_CONFIG,
  NeioreAuthService,
  AuthenticationModule,
  AuthorizationModule,
];

/**
 * NeioreModule - single entry point for authentication and authorization.
 *
 * NeioreModule.forRoot({...}) or NeioreModule.forRootAsync({ useFactory, inject })
 */
@Module({})
export class NeioreModule {
  static forRoot(config: NeioreModuleConfig, options: NeioreModuleOptions = {}): DynamicModule {
    const validated = validateConfig(config);

    return {
      module: NeioreModule,
      global: options.isGlobal ?? true,
      imports: [AuthenticationModule, AuthorizationModule],
      providers: [{ provide: NEIORE_MODULE_CONFIG, useValue: validated }, ...sharedProviders],
      exports: sharedExports,
    };
  }

  static forRootAsync(options: NeioreModuleAsyncOptions): DynamicModule {
    return {
      module: NeioreModule,
      global: options.isGlobal ?? true,
      imports: [...(options.imports ?? []), AuthenticationModule, AuthorizationModule],
      providers: [
        {
          provide: NEIORE_MODULE_CONFIG,
          useFactory: async (...args: unknown[]) =>
            validateConfig(await options.useFactory(...(args as never[]))),
          inject: options.inject ?? [],
        },
        ...sharedProviders,
      ],
      exports: sharedExports,
    };
  }
}
