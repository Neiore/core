---
title: Authorization overview
sidebar_label: Overview
sidebar_position: 1
---

Authorization answers **may this user do this**. It runs after authentication and **fails closed**.

## Enable it

```ts
authorization: {
  enabled: true,
  globalGuard: true,          // evaluate every route
  abilityFactory: AppAbilities, // needed only for CASL checks
}
```

:::danger `enabled: false` ignores every rule
When authorization is disabled, `@Roles`, `@Authorize` and the rest have **no effect**.
:::

## Choose a tool

| Need | Use |
| --- | --- |
| Any signed-in user | `@AllowAuthenticated()` |
| Coarse access by job | [`@Roles` / `@Permissions`](./roles-and-permissions.md) |
| "May read articles" style abilities | [`@CheckAbility` with CASL](./casl-abilities.md) |
| Combine conditions | [`@Authorize`](./declarative-rules.md) |
| Ownership or attributes of an entity | [`@Resource`](./resources.md) |
| Custom logic | [`@Policy`](./policies.md) |
| Decisions inside a service | [`AuthorizationService`](./programmatic-checks.md) |

## Combining decorators

- Different kinds on one route are **all** required (AND).
- For the same kind, the method replaces the controller. A method `@Roles('a')` replaces the controller's `@Roles('b')`; they are not merged.
- `@AllowAuthenticated()` applies only when no rule is declared.

## Routes with no rule

They answer `403 Access denied`. `defaultBehavior: 'allow-authenticated'` changes that for the whole application; prefer marking the individual routes.

## Without global guards

```ts
@UseGuards(NeioreAuthGuard, AuthorizationGuard) // order matters
```

`authorization.enabled` must still be `true`.
