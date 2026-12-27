# TypeScript and application user types

This page documents how application-defined user types interact with the public `AuthenticatedUser` type. Every statement was
checked with the TypeScript compiler against the built package (the `// file:` blocks below are compiled by `yarn check:docs`).

## The public type

```ts
interface AuthenticatedUser {
  id: string;
  roles?: string[];
  permissions?: string[];
  [key: string]: unknown; // index signature: any extra property is allowed
}

interface UserResolver<TIdentity = AuthenticatedUser, TUser = AuthenticatedUser> {
  resolve(identity: TIdentity): Promise<TUser | null | undefined> | TUser | null | undefined;
}
```

`authentication.userResolver` accepts a class or an instance whose `resolve()` returns an `AuthenticatedUser` (or `null`/`undefined`
to reject).

## What compiles and what does not

| Declaration of your user                                              | As the return type of a resolver registered in `forRoot`                          | As a `@CurrentUser()` parameter |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------- |
| Minimal `AuthenticatedUser`                                           | Compiles                                                                          | Compiles                        |
| `type` alias with an `id: string` property (extra properties allowed) | **Compiles**                                                                      | Compiles                        |
| `interface` with an `id: string` property                             | **Does not compile** (`Index signature for type 'string' is missing in type '…'`) | Compiles                        |
| `interface … extends AuthenticatedUser`                               | Compiles                                                                          | Compiles                        |

The cause is a TypeScript rule, not a Neiore behaviour: a `type` alias of an object literal type gets an implicit index signature, an
`interface` does not, so an interface is not assignable to a type that declares one. Adding the generic parameter
(`UserResolver<AuthenticatedUser, MyInterface>`) does **not** help when the resolver is passed to `forRoot`, because the option is typed with the
default parameters.

## Recommended patterns

```ts
// file: user-types.ts
import { Injectable } from '@nestjs/common';
import { AuthenticatedUser, CurrentUser, NeioreModule, UserResolver } from '@neiore/core';

// 1. Minimal: nothing to declare.
export const minimal: AuthenticatedUser = { id: 'user-1' };

// 2. Application-specific user as a type alias (recommended).
export type AppUser = {
  id: string;
  email: string;
  roles: string[];
  permissions: string[];
  department: string;
};

// 3. An interface that extends AuthenticatedUser also works.
export interface StaffUser extends AuthenticatedUser {
  department: string;
}

@Injectable()
export class AppUserResolver implements UserResolver {
  resolve(identity: AuthenticatedUser): AppUser {
    return {
      id: identity.id,
      email: 'ada@demo.example',
      roles: ['member'],
      permissions: [],
      department: 'research',
    };
  }
}

export class ProfileController {
  // Handler parameters are not checked against AuthenticatedUser: you may annotate them with your own type.
  profile(@CurrentUser() user: AppUser) {
    return user.email;
  }
}

export const module = NeioreModule.forRoot({
  authentication: {
    jwt: { secret: 'k3x9-m2p7-q8w4-z6v1-'.repeat(2) },
    userResolver: AppUserResolver,
  },
});
```

## Limitations

- `@CurrentUser()` does not infer the parameter type; you annotate it yourself. Annotating it with a type your resolver does not return is
  not detected by the compiler.
- The `userResolver` option requires a return type assignable to `AuthenticatedUser`; use one of the patterns above.
