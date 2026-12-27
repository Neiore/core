---
title: Decorators
sidebar_position: 2
---

All are exported from `@neiore/core`.

| Decorator | On | Effect |
| --- | --- | --- |
| `@Public()` | class, method | No authentication or authorization |
| `@UseStrategy(...names)` | class, method | Choose strategies |
| `@CurrentUser(property?)` | parameter | `request.user` or one property |
| `@AllowAuthenticated()` | class, method | Any authenticated user, if no other rule |
| `@Roles(...roles)` | class, method | At least one |
| `@Permissions(...permissions)` | class, method | All |
| `@CheckAbility(...{ action, subject })` | class, method | Every ability |
| `@Authorize(options)` | class, method | [Declarative rules](../authorization/declarative-rules.md) |
| `@Policy(...policies)` | class, method | Every policy returns `true` |
| `@Resource(options)` | class, method | Where the entity comes from |

## `ResourceOptions`

```ts
type ResourceOptions =
  | {
      source: 'params' | 'body' | 'query';
      property?: string;
      loader?: Type<ResourceLoader> | ResourceLoader;
      allowUntrustedInput?: boolean;
      optional?: boolean;
    }
  | { resolver: Type<ResourceResolver> | ResourceResolver; optional?: boolean };
```

Method metadata takes precedence over controller metadata of the same kind.
