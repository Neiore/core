# Custom Passport strategies

Neiore ships the JWT strategy. Everything else (API keys, mTLS, signed headers, any credential you can verify) plugs in through
`authentication.strategies`, using any [Passport](https://www.passportjs.org/) strategy.

## Registration forms

`CustomStrategyRegistration` has a `name` and **exactly one** of `strategy` or `factory`:

| Form                                   | Use it when                                                                                                                                        |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ name, strategy: instance }`         | You already have the strategy object                                                                                                               |
| `{ name, strategy: StrategyClass }`    | The strategy needs your services (repository, configuration, ...): register the class in your `providers` and Nest builds it with its dependencies |
| `{ name, factory: (ctx) => strategy }` | You need the module context: `ctx.userResolver` is the configured resolver. May be `async`                                                         |

Rules, all checked at startup: names are unique, `jwt`, `session` and `local` are reserved, the default strategy must exist, and every
registration must have an `authenticate()` method. Any error while creating a strategy stops the application from starting; it never
starts half-configured.

## Example: an API key strategy

```ts
// file: api-key.strategy.ts
import { AuthenticatedUser, UserResolver } from '@neiore/core';
import { finalizeIdentity } from '@neiore/core/extension';

type Callbacks = {
  success(user: unknown): void;
  fail(challenge?: unknown, status?: number): void;
  error(error: Error): void;
};

/** A minimal Passport strategy: Passport calls authenticate() with the request. */
export class ApiKeyStrategy {
  name = 'api-key';

  constructor(
    private readonly keys: Record<string, string>, // key -> service id (use hashed keys in a real system)
    private readonly resolver?: UserResolver,
  ) {}

  authenticate(
    this: ApiKeyStrategy & Callbacks,
    req: { headers: Record<string, string | undefined> },
  ) {
    const id = this.keys[req.headers['x-api-key'] ?? ''];
    if (!id) return this.fail('invalid api key', 401);
    // finalizeIdentity runs the configured UserResolver and rejects anything that is not a user object.
    finalizeIdentity({ id, provider: 'api-key' } as AuthenticatedUser, this.resolver).then(
      (user) => this.success(user),
      (error) => this.error(error),
    );
  }
}
```

```ts
// file: app.module.ts
import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';
import { ApiKeyStrategy } from './api-key.strategy';

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        globalGuard: true,
        jwt: {
          secret: process.env.JWT_SECRET as string,
          issuer: 'https://api.example.com',
          audience: 'example-api',
        },
        // As an instance:
        strategies: [
          { name: 'api-key', strategy: new ApiKeyStrategy({ 'k-123': 'reporting-service' }) },
        ],
        // ...or from a factory, which receives the shared UserResolver:
        // strategies: [{ name: 'api-key', factory: ({ userResolver }) => new ApiKeyStrategy({ 'k-123': 'reporting-service' }, userResolver) }],
      },
      authorization: { enabled: true, globalGuard: true },
    }),
  ],
})
export class AppModule {}
```

## Selecting a strategy

```ts
// file: machine.controller.ts
import { Controller, Get } from '@nestjs/common';
import { AllowAuthenticated, AuthenticatedUser, CurrentUser, UseStrategy } from '@neiore/core';

@Controller('machine')
export class MachineController {
  @UseStrategy('api-key') // only the API key strategy is consulted for this route
  @AllowAuthenticated()
  @Get()
  whoAmI(@CurrentUser() user: AuthenticatedUser) {
    return { id: user.id };
  }

  @UseStrategy('jwt', 'api-key') // either credential works; the first success wins
  @AllowAuthenticated()
  @Get('either')
  either(@CurrentUser() user: AuthenticatedUser) {
    return { id: user.id };
  }
}
```

- **Default strategy:** `authentication.defaultStrategy` decides what a route without `@UseStrategy()` uses (`jwt` unless you change it).
  The JWT strategy stays selectable by name with `@UseStrategy('jwt')`.
- An unknown name in `@UseStrategy()` answers `401` and never reaches the handler; the name is not echoed to the client.

## `NeiorePassportStrategy`: strategies built from a Passport class

`@nestjs/passport`'s `PassportStrategy(Strategy)` registers every strategy it creates on the **process-wide** Passport singleton, so two
Neiore modules in one process would overwrite each other's strategies of the same name. `NeiorePassportStrategy(Strategy, 'name')` from
`@neiore/core/extension` is its drop-in replacement: the strategy is registered only on the Passport instance that belongs to its own
Neiore module.

```ts
// snippet: header-token.strategy.ts (needs passport-custom, your own dependency)
import { Injectable } from '@nestjs/common';
import { NeiorePassportStrategy } from '@neiore/core/extension';
import { Strategy } from 'passport-custom'; // any Passport strategy class you depend on

@Injectable()
export class HeaderTokenStrategy extends NeiorePassportStrategy(Strategy, 'header-token') {
  async validate(req: { headers: Record<string, string> }) {
    return req.headers['x-token'] === 'let-me-in'
      ? { id: 'token-user', provider: 'header-token' }
      : null;
  }
}
// strategies: [{ name: 'header-token', strategy: HeaderTokenStrategy }]
```

(`passport-custom` is **your** dependency in this example; Neiore does not ship it.)

**Rejecting an identity.** Return a falsy value, throw `UnauthorizedException`, or call `this.fail(...)` to answer `401`. Any other error thrown by your strategy (or its `UserResolver`) is treated as a failure of your own code: Neiore answers a generic `500`, logs the cause on the server with credentials redacted, and never turns it into a success. An `HttpException` keeps its status.

## Class strategies and dependency injection

A strategy **class** is resolved from **your application's** dependency-injection container, the same way a `userResolver` class is. Register the
class in the `providers` of one of your modules and Nest builds it with whatever it injects: services, repositories behind an injection token,
configuration providers.

```ts
// file: account-key.strategy.ts
import { Inject, Injectable, Module, Type } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';
import { NeiorePassportStrategy } from '@neiore/core/extension';

export interface AccountRepository {
  findByKey(key: string): Promise<{ id: string; roles: string[] } | undefined>;
}
export const ACCOUNTS = Symbol('ACCOUNTS');

@Injectable()
export class AppSettings {
  readonly headerName = 'x-account-key';
}

type Callbacks = {
  success(user: unknown): void;
  fail(challenge?: unknown, status?: number): void;
  error(error: Error): void;
};
class Base {
  name = 'account-key';
  authenticate(this: Base & Callbacks) {
    this.fail('not implemented', 401);
  }
}

@Injectable()
export class AccountKeyStrategy extends NeiorePassportStrategy(
  Base as unknown as Type<object>,
  'account-key',
) {
  constructor(
    @Inject(ACCOUNTS) private readonly accounts: AccountRepository,
    private readonly settings: AppSettings,
  ) {
    super();
  }

  authenticate(
    this: AccountKeyStrategy & Callbacks,
    req: { headers: Record<string, string | undefined> },
  ) {
    const key = req.headers[this.settings.headerName] ?? '';
    this.accounts.findByKey(key).then(
      (account) =>
        account
          ? this.success({ id: account.id, roles: account.roles, provider: 'account-key' })
          : this.fail('unknown key', 401),
      (error: Error) => this.error(error),
    );
  }
}

class InMemoryAccounts implements AccountRepository {
  async findByKey(key: string) {
    return key === 'demo-key' ? { id: 'acct-1', roles: ['reader'] } : undefined;
  }
}

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        globalGuard: true,
        jwt: { secret: 'k3x9-m2p7-q8w4-z6v1-'.repeat(2) },
        strategies: [{ name: 'account-key', strategy: AccountKeyStrategy }],
      },
      authorization: { enabled: true, globalGuard: true },
    }),
  ],
  // Registered as providers of YOUR module: Nest builds the strategy with its dependencies.
  providers: [AppSettings, { provide: ACCOUNTS, useClass: InMemoryAccounts }, AccountKeyStrategy],
})
export class AppModule {}
```

Behaviour you can rely on:

- The instance is the container's singleton: it shares your services and follows the provider's lifecycle hooks (`onModuleInit`,
  `onModuleDestroy`).
- **Scope.** The strategy is created once at start-up, so it must use the default (singleton) scope. A request- or transient-scoped class is
  refused at startup with a message saying so.
- **Missing dependencies stop startup** with a message naming the strategy, the Nest error and the fix ("Register `<Class>` in the `providers` of one of your modules").
  Circular dependencies are reported by Nest as for any provider.
- A class that is _not_ registered is still instantiated through Nest, which only works when its dependencies are resolvable from Neiore's own module
  (typically: it has none).
- **Duplicate names** are rejected when the module is defined (`already used`).
- The factory form (`factory: ({ userResolver }) => strategy`) and the instance form keep working unchanged; use a factory when you want to build
  the strategy yourself and receive the configured `UserResolver`.

### Common dependency-injection errors

| Error or symptom                                                          | Cause                                                                  | Fix                                                               |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Startup error `Neiore could not create the authentication strategy "x" …` | The class, or something it injects, is not a provider                  | Add the class and its dependencies to the `providers` of a module |
| `… registered with request or transient scope …`                          | The strategy provider is not a singleton                               | Use the default scope                                             |
| Strategy "ignored"                                                        | The route has no `@UseStrategy('name')` and `defaultStrategy` is `jwt` | Add the decorator or set `defaultStrategy`                        |
| `Authentication strategy "x" is registered twice` / `already used`        | Two registrations share a name                                         | Give each strategy a unique name                                  |

## Lifecycle and isolation

- Strategies are registered when the application initializes and **removed when it shuts down** (`app.close()`).
- Separate applications (or test modules) in one process never share strategies, even with the same name.
