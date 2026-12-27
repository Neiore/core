---
title: TypeScript
sidebar_position: 6
---

## The user type

```ts
interface AuthenticatedUser {
  id: string;
  roles?: string[];
  permissions?: string[];
  [key: string]: unknown;
}
```

## Declare your own

```ts
type AppUser = { id: string; email: string; roles: string[] };   // works
interface StaffUser extends AuthenticatedUser { team: string }  // works
```

A plain `interface` that does not extend `AuthenticatedUser` cannot be returned from a resolver passed to `forRoot`: TypeScript reports *Index signature for type 'string' is missing*. Use a `type` alias or extend `AuthenticatedUser`.

`@CurrentUser() user: AppUser` always compiles. The compiler does **not** check that your resolver really returns that shape.
