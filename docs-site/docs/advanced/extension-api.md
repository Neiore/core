---
title: Extension API
sidebar_position: 3
---

`@neiore/core/extension` holds the building blocks for custom strategies. It follows semantic versioning with the main entry point.

| Export | Purpose |
| --- | --- |
| `NeiorePassportStrategy(Strategy, name)` | Base class isolated to your module |
| `finalizeIdentity(identity, resolver?)` | Run the resolver; reject a non-object result with `401` |
| `claimList(value)` | Normalise a claim to `string[]` |
| `asStrategyOptions<T>(options)` | Pass options to a Passport library whose types are incomplete, without `any` |
| Types | `CustomStrategyRegistration`, `StrategyFactoryContext`, `PassportStrategyLike`, `UserResolver`, `AuthenticatedUser` |

```ts
claimList('admin');          // ['admin']
claimList(['a', 3, 'b']);    // ['a', 'b']
claimList({ admin: true });  // []
```

`finalizeIdentity` returns the identity unchanged when no resolver is given.
