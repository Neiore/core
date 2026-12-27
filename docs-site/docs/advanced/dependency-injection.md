---
title: Dependency injection
sidebar_position: 2
---

Every class you hand to Neiore is resolved in this order:

1. If it is registered as a provider anywhere in your application, **that instance** is used, with its dependencies and lifecycle hooks.
2. Otherwise Neiore creates it through Nest inside its own module, which only works if its dependencies are global or it has none.

Always register your classes as providers. It is predictable and testable.

```ts
providers: [UsersService, AppUserResolver, MemoryRefreshTokenStore, AccountKeyStrategy]
```

## Scope

These components are created once, so they must be **singletons**. A request- or transient-scoped strategy, resolver or store is refused with a message that says so.

## Common errors

| Message | Fix |
| --- | --- |
| `Neiore could not create the …` | Add the class and what it injects to `providers` |
| `… registered with request or transient scope …` | Use the default scope |
| `Authentication strategy "x" is not a Passport strategy` | The object needs `authenticate()` |

## Injection tokens

`NEIORE_MODULE_CONFIG` is exported if you need to inject the validated configuration. It holds secrets.
