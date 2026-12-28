---
title: Roles and permissions
sidebar_position: 2
---

```ts
@Roles('admin', 'editor')                        // at least ONE
@Permissions('articles.read', 'articles.export') // ALL
```

Values come from `request.user.roles` and `request.user.permissions`, supplied by your token claims or, better, your [UserResolver](../authentication/user-resolver.md).

- A value may be a string or an array of strings. Anything else grants nothing.
- Matching is exact: the role `administrator` does not satisfy `admin`.

| Denied by | Message |
| --- | --- |
| `@Roles` | `Insufficient role permissions` |
| `@Permissions` | `Insufficient permissions` |

## Roles or permissions?

Roles describe *who someone is*; permissions describe *what they may do*. Permissions keep controllers stable when your organisation changes, because only the mapping from role to permissions moves.
