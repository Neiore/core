# UserResolver

## Why it exists

A JWT proves _who the token says it is for_; your application usually needs _its own user_: a database row, an application id, the roles and
permissions your system grants today. `UserResolver` is the hook where the verified identity becomes that user.

## When it is invoked

| Identity source | Is the resolver called? |
| --- | --- |
| Built-in JWT strategy | Yes, after the token is verified, on every authenticated request |
| Custom strategy built by a `factory` | Only if your strategy calls it. The factory receives it as `userResolver`; pass it to `finalizeIdentity` |
| Custom strategy registered as a class or an instance | **No.** Neiore does not call it for these; resolve your user inside the strategy, or use a `factory` |

See [custom-strategies.md](./custom-strategies.md).

## Responsibilities

- **Identity source.** The verified identity comes from a strategy: the JWT strategy (the verified claims plus `id` = `sub`) or your own
  Passport strategy (whatever it built, for example a subject verified by an external system).
- **Your application.** It owns the user store and the mapping from an authenticated subject to a user. Neiore is database-agnostic and
  never reads or writes your users.
- **Externally authenticated identities.** When a token or an assertion was issued by a system outside your application, Neiore verifies the
  token (signature, issuer, audience, expiry) and hands you the verified subject. Whether that subject is linked to one of your users, and
  how, is your policy.
- **Retrieving your own user.** `resolve()` is where you look the user up (a repository, a service, a cache) and return it. Inject what you
  need; the class is built by your application container.
- **How Neiore consumes it.** The returned object becomes `request.user`, what `@CurrentUser()` reads and what authorization evaluates.
- **Unresolved identity.** Returning `null`/`undefined` means "no such user": `401`.

```ts
interface UserResolver<TIdentity = AuthenticatedUser, TUser = AuthenticatedUser> {
  resolve(identity: TIdentity): Promise<TUser | null | undefined> | TUser | null | undefined;
}
```

- `identity` is the normalized identity: for JWT, all verified claims plus `id` (= `sub`); for a custom strategy, what the strategy built
  (`id`, `email`, `name`, `username`, `provider`, `profile`, ...).
- What you return becomes `request.user`, the value `@CurrentUser()` reads and what authorization evaluates (`roles`, `permissions`, ...).
- **Return `null` (or `undefined`) to reject**: the request is answered `401`.
- Without a resolver, the identity itself is `request.user` (for JWT: the claims plus `id`).

## Fail-closed behaviour

| The resolver…                                                              | Result                                                                                             |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| returns an object                                                          | authenticated; that object is `request.user`                                                       |
| returns `null` / `undefined`                                               | `401`                                                                                              |
| returns anything that is not an object (string, number, `true`, array)     | `401`                                                                                              |
| throws an `HttpException`                                                  | that status and body (you chose them, for example `403 Account suspended`)                         |
| throws or rejects with any other error                                     | generic `500`; the error is logged server-side (credentials redacted) and never sent to the client |
| is never called for a token that fails verification or has no string `sub` | `401` before the resolver runs                                                                     |

A failing resolver can never turn into a successful authentication. An infrastructure failure (your database is down) is reported as a server error, not as an authentication failure.

## Class resolver (dependency injection)

```ts
// file: users.service.ts
import { Injectable } from '@nestjs/common';

export interface UserRow {
  id: string;
  roles: string[];
  permissions: string[];
}

@Injectable()
export class UsersService {
  async findByExternalSubject(subject: string): Promise<UserRow | null> {
    // Query your database here.
    return subject === 'ghost'
      ? null
      : { id: `app-${subject}`, roles: ['editor'], permissions: ['posts:write'] };
  }
}
```

```ts
// file: app-user.resolver.ts
import { Injectable } from '@nestjs/common';
import { AuthenticatedUser, UserResolver } from '@neiore/core';
import { UsersService } from './users.service';

@Injectable()
export class AppUserResolver implements UserResolver {
  constructor(private readonly users: UsersService) {}

  async resolve(identity: AuthenticatedUser) {
    const row = await this.users.findByExternalSubject(String(identity.sub ?? identity.id));
    if (!row) return null; // unknown application user: reject
    return {
      id: row.id, // your application id
      externalSubject: identity.sub ?? identity.id,
      email: identity.email,
      username: identity.username,
      roles: row.roles, // from your database, not from the token
      permissions: row.permissions,
    };
  }
}
```

```ts
// file: app.module.ts
import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';
import { AppUserResolver } from './app-user.resolver';
import { UsersService } from './users.service';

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
        userResolver: AppUserResolver,
      },
      authorization: { enabled: true, globalGuard: true },
    }),
  ],
  // Register the resolver (and what it injects) as providers of your own module: Nest then builds it with its dependencies.
  providers: [UsersService, AppUserResolver],
})
export class AppModule {}
```

> **Dependency injection rule.** A resolver class is taken from the container when your application registers it as a provider (as above).
> Only when it is not registered does Neiore instantiate it itself, in the scope of its own module, where only **global** modules are
> visible. A resolver whose dependencies cannot be resolved stops the application at startup. It never runs without its dependencies.

## Instance resolver

```ts
authentication: {
  userResolver: { resolve: (identity) => ({ ...identity, id: `app-${identity.id}` }) },
}
```

The exact object you pass is used: it is not cloned, so `this` and any state it holds are yours.

## Mapping identities

| You need                           | Read it from the identity                              |
| ---------------------------------- | ------------------------------------------------------ |
| External subject                   | `identity.sub` / `identity.id`                         |
| Email, username, display name      | `identity.email`, `identity.username`, `identity.name` |
| Which strategy produced it         | `identity.provider` (`undefined` for JWT)              |
| Application id, roles, permissions | **your database**, returned from `resolve()`           |

Return the roles and permissions your system holds **now** instead of trusting stale token claims.

## Sensitive data

Do not copy credentials (tokens, secrets) onto the object you return unless you mean to expose them: it is `request.user` and handlers
commonly serialize it.
