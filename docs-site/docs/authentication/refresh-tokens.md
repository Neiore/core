---
title: Refresh tokens
sidebar_position: 4
---

A refresh token obtains a new pair without your application checking the caller's original credential again.

## Enable them

<Sample file="refresh/app.module.ts" />

Refresh tokens are signed with `HS256` and their own secret, even when access tokens use RSA or ECDSA. Refresh lifetimes use a number of seconds or `s`, `m`, `h`, `d`, `w` (for example `12h`).

## Routes are yours

<Sample file="refresh/token.controller.ts" />

The callback given to `refreshTokens` must keep the same `sub`.

## Two modes

| | Without a store | With a `RefreshTokenStore` |
| --- | --- | --- |
| Each token works once | No | Yes |
| Reuse detected | No | Yes, the whole family is revoked |
| Revocation | No | Yes |
| Allowed in production | Only with `allowStatelessRefresh: true` | Yes |

`auth.refreshRotationMode` returns `'single-use'` or `'stateless'`.

## The store contract

```ts
interface RefreshTokenStore {
  store(tokenId: string, subject: string, expiresAtSeconds: number, familyId?: string): void | Promise<void>;
  consume(tokenId: string, subject: string): boolean | Promise<boolean>; // atomic
  revoke(tokenId: string, subject: string): void | Promise<void>;
  revokeFamily?(familyId: string, subject: string): void | Promise<void>; // required in production
}
```

| Method | Called when | If it throws |
| --- | --- | --- |
| `store` | A token is issued, before the old one is consumed | `503`, no tokens returned |
| `consume` | A token is presented for rotation | `503`, no replacement returned |
| `revoke` | You revoke, or a just-issued token is discarded | `503` from `revokeRefreshToken` |
| `revokeFamily` | A used token is presented again | Ignored; the request is still `401` |

:::warning `consume` must be atomic
Use one conditional delete or compare-and-set in your storage, returning `true` to exactly one caller. Reading and then writing lets two requests both succeed.
:::

## An in-memory example

<Sample file="refresh/memory-refresh-store.ts" />

It is not suitable for more than one process or for production.

## Behaviour

| Case | Result |
| --- | --- |
| Valid token | Consumed; new pair in the same family; same session end |
| Same token presented again | `401`; the family is revoked |
| Two simultaneous refreshes | At most one succeeds |
| Revoked token | `401` |
| Session past `absoluteExpiresIn` | `401` |

Clients should serialise their refresh calls and always keep the newest token.

## Revocation does not cancel access tokens

Access tokens are verified without consulting the store, so one already issued works until it expires. Keep it short-lived, and make your `UserResolver` reject disabled users: it runs on every request.
