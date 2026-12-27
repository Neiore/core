# Getting started

This guide takes an existing NestJS application from nothing to authenticated and authorized routes. Everything runs inside your
application: Neiore needs no external service and no hosted account.

## Requirements

Node.js 22 or later (NestJS 12 needs 22.12 or later) and NestJS 11 or 12. See [node-support.md](./node-support.md) for the declared ranges
and the combinations that were tested.

## Installation

```bash
npm install @neiore/core
# or
pnpm add @neiore/core
```

`@nestjs/common`, `@nestjs/core`, `@nestjs/passport`, `passport`, `@casl/ability`, `reflect-metadata` and `rxjs` are **peer dependencies**:
your application and Neiore share one copy of each. npm 7+ and pnpm install missing peers on their own. A bare `npm install @neiore/core`
therefore resolves the newest supported NestJS; an existing NestJS 11 application keeps the Nest version it already has.
Your HTTP platform is the one your application already uses. The examples and tests run on `@nestjs/platform-express`; Fastify has not been verified.

## Installing a local archive

To try a build that is not on the npm registry, pack it in the Neiore package directory and install the archive in your application:

```bash
# in the Neiore package directory, after building
npm pack                                   # creates neiore-core-2.0.0.tgz

# in your NestJS application
npm install /path/to/neiore-core-2.0.0.tgz
# or
pnpm add /path/to/neiore-core-2.0.0.tgz
```

## 1. Register the module

```ts
// file: app.module.ts
import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';
import { TokensController } from './tokens.controller';
import { ReportsController } from './reports.controller';

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        globalGuard: true, // every route needs a valid token unless it is @Public()
        jwt: {
          secret: process.env.JWT_SECRET as string, // at least 32 characters, see configuration.md
          issuer: 'https://api.example.com',
          audience: 'example-api',
        },
      },
      authorization: {
        enabled: true,
        globalGuard: true, // every route must declare a rule (fail-closed)
      },
    }),
  ],
  controllers: [TokensController, ReportsController],
})
export class AppModule {}
```

Generate a secret once and keep it in your secret store:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## 2. Issue tokens for an identity your application has established

Neiore does not establish who a caller is and does not store users. Your application decides that with its own code (its own identity source), then asks `NeioreAuthService` for tokens.

```ts
// file: tokens.controller.ts
import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import { NeioreAuthService, Public } from '@neiore/core';

@Controller('auth')
export class TokensController {
  constructor(private readonly auth: NeioreAuthService) {}

  @Public()
  @Post('tokens')
  async issue(@Body() body: { clientId: string }) {
    // Replace with your own check of who is asking, using your own identity source.
    if (body.clientId !== 'demo-client') {
      throw new UnauthorizedException();
    }
    return this.auth.generateTokens({ sub: 'user-1', roles: ['admin'] });
  }
}
```

## 3. Protect routes

Register the two controllers below in the module (step 1 already does). Set `JWT_SECRET` before starting the application.

```ts
// file: reports.controller.ts
import { Controller, Get } from '@nestjs/common';
import { AllowAuthenticated, AuthenticatedUser, CurrentUser, Roles } from '@neiore/core';

@Controller('reports')
export class ReportsController {
  @Roles('admin')
  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return { requestedBy: user.id };
  }

  @AllowAuthenticated() // any authenticated user, no further rule
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }
}
```

Call it:

```bash
TOKEN=$(curl -s -X POST localhost:3000/auth/tokens -H 'content-type: application/json' \
  -d '{"clientId":"demo-client"}' | jq -r .accessToken)
curl -i localhost:3000/reports -H "authorization: Bearer $TOKEN"   # 200
curl -i localhost:3000/reports                                      # 401
```

Authentication failures answer `401`, authorization failures `403`, and a route without any declared rule is denied (`403`) unless it is
marked `@AllowAuthenticated()` or `@Public()`.

To run it, create the usual `main.ts`:

```ts
// file: main.ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(3000);
}
void bootstrap();
```

## Where to go next

| You want to…                                   | Read                                           |
| ---------------------------------------------- | ---------------------------------------------- |
| Verify tokens from an identity provider (JWKS) | [jwt-and-jwks.md](./jwt-and-jwks.md)           |
| Rotate and revoke refresh tokens               | [refresh-tokens.md](./refresh-tokens.md)       |
| Map the token identity to your own user        | [user-resolver.md](./user-resolver.md)         |
| Add API keys or another Passport strategy      | [custom-strategies.md](./custom-strategies.md) |
| Roles, permissions, CASL, policies, resources  | [authorization.md](./authorization.md)         |
| Every option, and what production requires     | [configuration.md](./configuration.md)         |
| Something does not work                        | [troubleshooting.md](./troubleshooting.md)     |
