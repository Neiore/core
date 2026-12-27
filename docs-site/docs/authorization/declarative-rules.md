---
title: Declarative rules
sidebar_position: 4
---

`@Authorize` expresses a rule, or groups of rules, in one place.

## A rule

```ts
interface AuthorizationRule {
  role?: string;
  permission?: string;
  action?: string;               // with subject: a CASL check
  subject?: string | ClassType;
  condition?: Record<string, string | number | boolean | null | undefined>;
}
```

All criteria in one rule must pass. A rule with no criteria **denies**, and so does `action` without `subject` or the reverse.

## Groups

```ts
@Authorize({ action: 'read', subject: 'Article' })
@Authorize({ anyOf: [{ role: 'admin' }, { permission: 'articles.manage' }] })
@Authorize({ allOf: [{ permission: 'articles.update' }, { condition: { authorId: '$user.id' } }] })
```

Own criteria, `anyOf` and `allOf` are combined with AND. An empty `anyOf` or `allOf` denies.

:::note
These are three alternative examples. Use one `@Authorize` per route: repeating it does not combine them.
:::

## Conditions

A condition compares fields of the loaded [resource](./resources.md) with literal values or with `'$user.<path>'`:

```ts
{ condition: { authorId: '$user.id', 'owner.team': '$user.profile.team', archived: false } }
```

- Paths may be dotted.
- A number and the same digits as a string are equal (`1` and `'1'`).
- `null` and `undefined` never match.
- Only equality exists. For anything richer, use [CASL](./casl-abilities.md) or a [policy](./policies.md).
- Without a resource, a condition denies.

A denial answers `403 Authorization denied`.
