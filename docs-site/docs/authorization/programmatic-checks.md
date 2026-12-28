---
title: Programmatic checks
sidebar_position: 7
---

Inject `AuthorizationService` to decide inside a service or handler.

| Method | Result |
| --- | --- |
| `can(user, action, subject, context?)` | `Promise<boolean>` |
| `assertCan(user, action, subject, context?)` | Resolves, or throws `InsufficientPermissionsException` (`403`) |
| `createAbility(user, context?)` | The CASL ability |

```ts
const ability = await this.authorization.createAbility(user);
const visible = articles.filter((a) => ability.can('read', subject('Article', { ...a })));
```

`subject` here is CASL's helper from `@casl/ability`, which tags a plain object with its type. Pass it a copy, since it marks the object.

`subject` in `can` may be a type name, a class, or an entity CASL can identify. A plain object literal must be tagged as above, or conditions will not be matched against the intended type.

The same fail-closed rules apply: without a factory, everything is denied.
