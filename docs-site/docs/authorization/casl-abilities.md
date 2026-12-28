---
title: CASL abilities
sidebar_position: 3
---

[CASL](https://casl.js.org/) describes abilities as *action on subject, under conditions*. You provide an `AbilityFactory`; Neiore asks it for each user.

## Write the factory

<Sample file="authorization/abilities.ts" />

`createForUser(user, context)` may be async. `context.request` is available. The result is cached per request and user.

## Require abilities

```ts
@CheckAbility({ action: 'read', subject: 'Article' })
@CheckAbility({ action: 'read', subject: 'Article' }, { action: 'read', subject: 'Comment' }) // all
```

## Type check or entity check

| On the route | What CASL checks |
| --- | --- |
| No `@Resource` | The **type**: may this user ever do this? |
| With `@Resource` | That **entity**, so conditions such as `{ authorId: user.id }` apply |

:::warning
A conditional rule passes a type-level check. To enforce ownership you **must** add [`@Resource`](./resources.md).
:::

## Without a factory

Every CASL check is denied, and a warning is logged at startup when authorization is enabled. `mode: 'custom'` turns CASL off deliberately; roles, permissions, conditions and policies still work.
