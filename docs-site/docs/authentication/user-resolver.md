---
title: UserResolver
sidebar_position: 5
---

A verified token says *who it is for*. Your application usually needs *its own user*: its id, and the roles and permissions that apply **now**. `UserResolver` is where one becomes the other.

```mermaid
flowchart LR
  I["Identity from a strategy<br/>(JWT claims + id)"] --> R["resolve(identity)<br/>your code"]
  D[(Your data)] --> R
  R --> U["request.user"]
```

## Example

<Sample file="resolver/users.service.ts" />

<Sample file="resolver/app-user.resolver.ts" />

<Sample file="resolver/app.module.ts" />

## Outcomes

| `resolve()` | Result |
| --- | --- |
| Returns an object | That object is `request.user` |
| Returns `null` or `undefined` | `401` |
| Returns a non-object (string, number, `true`, array) | `401` |
| Throws an `HttpException` | That status and body |
| Throws any other error | `500`, logged server-side |

## Which identity arrives

- **JWT:** every verified claim plus `id` (equal to `sub`).
- **Custom strategy:** whatever your strategy passed to `finalizeIdentity`.

The JWT strategy and `factory` strategies receive the resolver automatically. A class or instance strategy must call it itself, see [custom strategies](./custom-strategies.md).

## Tips

- Return roles and permissions from your data, not from token claims.
- Linking an external subject to one of your users is your policy. Do not treat an unverified e-mail address as proof.
- Do not put secrets on the returned object; handlers often serialise it.
- It runs on every authenticated request, so keep it fast.

You can also pass an instance: `userResolver: { resolve: (identity) => identity }`.
