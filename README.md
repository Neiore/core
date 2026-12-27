# Neiore

Database-agnostic authentication and authorization for NestJS, built on **Passport** and **CASL**. Package: `@neiore/core`.

- **Authentication:** JWT (HS, RS, ES and PS algorithms, JWKS with key rotation), refresh tokens, and your own Passport strategies.
- **Authorization:** roles, permissions, CASL abilities, resource conditions, resource loaders and policies.
- **Fail closed:** routes without a rule are denied, the token algorithm is pinned, and configuration is validated at startup.

Neiore is not a user-management platform. Your application owns its users, its storage and how people sign in. See
[What Neiore Does Not Provide](./docs/what-neiore-does-not-provide.md).

## Requirements

- Node.js 22 or later (NestJS 12 needs 22.12 or later).
- NestJS 11 or 12. See [Node, NestJS and TypeScript support](./docs/node-support.md) for what has been tested.

## Installation

```bash
npm install @neiore/core
# or
pnpm add @neiore/core
```

`@nestjs/common`, `@nestjs/core`, `@nestjs/passport`, `passport`, `@casl/ability`, `reflect-metadata` and `rxjs` are peer dependencies, so
your application and Neiore share one copy of each. npm 7+ and pnpm install missing peers automatically.

To try a local build instead of the registry package, run `npm pack` in the Neiore package directory and install the archive:

```bash
npm install /path/to/neiore-core-2.0.0.tgz
```

## Quick start

A module with JWT authentication, roles and a public route:

```ts
// file: app.module.ts
import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';
import { ArticlesController } from './articles.controller';

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        globalGuard: true, // every route needs a valid token unless marked @Public()
        jwt: {
          secret: process.env.JWT_SECRET as string, // at least 32 characters
          issuer: 'https://api.example.com', // required in production
          audience: 'example-api', // required in production
        },
      },
      authorization: {
        enabled: true,
        globalGuard: true, // every route must declare a rule
      },
    }),
  ],
  controllers: [ArticlesController],
})
export class AppModule {}
```

```ts
// file: articles.controller.ts
import { Controller, Delete, Get, Param, Post } from '@nestjs/common';
import {
  AllowAuthenticated,
  AuthenticatedUser,
  CurrentUser,
  NeioreAuthService,
  Public,
  Roles,
} from '@neiore/core';

@Controller('articles')
export class ArticlesController {
  constructor(private readonly auth: NeioreAuthService) {}

  @Public()
  @Get('health')
  health() {
    return { ok: true };
  }

  // Demonstration only: check the caller's identity with your own code before issuing tokens.
  @Public()
  @Post('demo-token')
  demoToken() {
    return this.auth.generateTokens({ sub: 'user-1', roles: ['admin'] });
  }

  @AllowAuthenticated()
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return { id: user.id };
  }

  @Roles('admin')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return { removed: id };
  }
}
```

The [getting started guide](./docs/getting-started.md) adds the bootstrap file and `curl` calls.

## Ownership rules with CASL

An `AbilityFactory` describes what each user may do, and a loader fetches the entity the rule applies to. Register the factory with
`authorization.abilityFactory` and both classes as providers of your module.

```ts
// file: ability.ts
import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { Controller, Injectable, Param, Patch } from '@nestjs/common';
import { AbilityFactory, AuthenticatedUser, Authorize, Resource, ResourceLoader } from '@neiore/core';

@Injectable()
export class AppAbilityFactory implements AbilityFactory {
  createForUser(user: AuthenticatedUser) {
    const { can, build } = new AbilityBuilder(createMongoAbility);
    can('update', 'Article', { authorId: user.id });
    return build();
  }
}

@Injectable()
export class ArticleLoader implements ResourceLoader {
  async load(id: unknown) {
    // Replace with your own query. Return null when nothing is found (the request answers 404).
    return id === '1' ? { id: '1', authorId: 'user-1' } : null;
  }
}

@Controller('drafts')
export class DraftsController {
  @Resource({ source: 'params', property: 'id', loader: ArticleLoader })
  @Authorize({ action: 'update', subject: 'Article' })
  @Patch(':id')
  update(@Param('id') id: string) {
    return { updated: id };
  }
}
```

## Decorators

| Decorator | Meaning |
| --- | --- |
| `@Public()` | No authentication and no authorization |
| `@UseStrategy('a', 'b')` | Choose the authentication strategy; the first success wins |
| `@CurrentUser()` | Read `request.user` or one of its properties |
| `@AllowAuthenticated()` | Any authenticated user |
| `@Roles('a', 'b')` | The user needs **any** of the roles |
| `@Permissions('x', 'y')` | The user needs **all** of the permissions |
| `@CheckAbility({ action, subject })` | The CASL ability must allow every listed requirement |
| `@Authorize(options)` | One declarative rule, `anyOf` or `allOf` |
| `@Policy(PolicyClass)` | Every policy must return `true` |
| `@Resource(options)` | Where the entity comes from |

Use one `@Authorize()` per route: a second one replaces the first. Combine conditions with `anyOf` and `allOf`.

## Guards and responses

Both guards are registered by the module and switched on with `authentication.globalGuard` and `authorization.globalGuard`. Per route, use
`@UseGuards(NeioreAuthGuard, AuthorizationGuard)`. Authentication runs first.

Authentication problems answer `401`, denied rules `403`, a required resource that is not found `404`, a failing refresh-token store `503`,
and an unexpected error thrown by your own code `500`. See [Errors and HTTP responses](./docs/errors-and-responses.md).

## Documentation

| Guide | Topic |
| --- | --- |
| [Getting started](./docs/getting-started.md) | Install and run a first application |
| [Configuration](./docs/configuration.md) | Every option and the production checklist |
| [Authentication](./docs/authentication.md) | Guards, strategies, `@Public`, `@CurrentUser` |
| [JWT and JWKS](./docs/jwt-and-jwks.md) | Algorithms, key rotation, failure behaviour |
| [Refresh tokens](./docs/refresh-tokens.md) | Rotation, reuse detection, the store contract |
| [UserResolver](./docs/user-resolver.md) | Connecting identities to your users |
| [Custom strategies](./docs/custom-strategies.md) | Any Passport strategy |
| [Authorization](./docs/authorization.md) | Roles, permissions, CASL, policies, resources |
| [What Neiore Does Not Provide](./docs/what-neiore-does-not-provide.md) | Responsibilities of your application |
| [API reference](./docs/api-reference.md) | Every public export |
| [Errors and HTTP responses](./docs/errors-and-responses.md) | What clients observe |
| [TypeScript and user types](./docs/typescript.md) | `AuthenticatedUser`, interfaces and type aliases |
| [Architecture](./docs/architecture.md) | How the pieces fit |
| [Security](./docs/security.md) | Security model and your responsibilities |
| [Node, NestJS and TypeScript support](./docs/node-support.md) | Versions |
| [Application-owned identity](./docs/external-identity.md) | Identity verified elsewhere |
| [Troubleshooting](./docs/troubleshooting.md) | Errors and fixes |
| [Migrating from 1.0.0](./docs/migration-1-to-1.md) | What changed |

[Changelog](./CHANGELOG.md) · [Security policy](./SECURITY.md)

## License

[MIT](./LICENSE)
