# Refresh tokens

Refresh tokens let a client obtain new access tokens without logging in again. Enable them with `jwt.refreshToken`:

```ts
jwt: {
  secret: process.env.JWT_SECRET,
  issuer: 'https://api.example.com',
  audience: 'example-api',
  expiresIn: '15m',
  refreshToken: {
    secret: process.env.JWT_REFRESH_SECRET, // different from the access secret, same strength rules
    expiresIn: '7d',                        // idle lifetime of one refresh token
    absoluteExpiresIn: '30d',               // end of the whole session; rotation never extends it
  },
}
```

Refresh tokens are signed HS256 with their own secret, carry `token_use: 'refresh'`, a token id (`jti`), a **family id** (`fid`, one per
issued session) and the absolute session end (`session_exp`). They are refused as access tokens and vice versa.

## Two modes

|                        | Stateless (no store)                                     | Persistent (`refreshTokenStore`)                                  |
| ---------------------- | -------------------------------------------------------- | ----------------------------------------------------------------- |
| Rotation               | A new pair is issued                                     | A new pair is issued **and** the old token is consumed atomically |
| Single use             | **No.** A refresh token can be replayed until it expires | Yes                                                               |
| Reuse detection        | No                                                       | Yes: the family is revoked                                        |
| Server-side revocation | No                                                       | Yes                                                               |
| Production             | Only with `allowStatelessRefresh: true`                  | Required otherwise                                                |

`NeioreAuthService.refreshRotationMode` reports `'single-use'` or `'stateless'`, so the mode is explicit and never assumed.

## The `RefreshTokenStore` contract

You implement it on top of your own storage. Neiore ships **no** storage adapter.

```ts
interface RefreshTokenStore {
  store(
    tokenId: string,
    subject: string,
    expiresAtSeconds: number,
    familyId?: string,
  ): void | Promise<void>;
  /** Atomically mark the token as used. Return false if it was already used, revoked, expired or unknown. */
  consume(tokenId: string, subject: string): boolean | Promise<boolean>;
  revoke(tokenId: string, subject: string): void | Promise<void>;
  /** Revoke every token of a family. Required in production. */
  revokeFamily?(familyId: string, subject: string): void | Promise<void>;
}
```

- `consume` **must be atomic** across all instances of your application (a single conditional update or delete that reports whether a record changed, or an
  atomic compare-and-set in your storage). Two simultaneous refreshes of one token must result in exactly one `true`.
- Always include the `subject` in the lookup. A token id presented for another subject must behave as unknown.
- Never throw details of your database upward in a way you would not want logged; Neiore does not forward store errors to clients.

## Complete example (in-memory, **for demonstration and tests only**)

> **Warning:** an in-memory store is lost on restart and is not shared between processes or containers. With more than one instance a
> refresh token would be accepted by one instance and unknown to another. Do not use it in a distributed production deployment.

```ts
// file: memory-refresh-store.ts
import { Injectable } from '@nestjs/common';
import { RefreshTokenStore } from '@neiore/core';

interface Entry {
  subject: string;
  familyId?: string;
  expiresAtSeconds: number;
}

@Injectable()
export class MemoryRefreshTokenStore implements RefreshTokenStore {
  private readonly live = new Map<string, Entry>();

  store(tokenId: string, subject: string, expiresAtSeconds: number, familyId?: string) {
    this.live.set(tokenId, { subject, familyId, expiresAtSeconds });
  }

  // Node runs this method to completion before any other request is handled, so check-and-delete is atomic here.
  consume(tokenId: string, subject: string) {
    const entry = this.live.get(tokenId);
    if (!entry || entry.subject !== subject) return false;
    this.live.delete(tokenId);
    return entry.expiresAtSeconds > Math.floor(Date.now() / 1000);
  }

  revoke(tokenId: string, subject: string) {
    if (this.live.get(tokenId)?.subject === subject) this.live.delete(tokenId);
  }

  revokeFamily(familyId: string, subject: string) {
    for (const [id, entry] of this.live) {
      if (entry.familyId === familyId && entry.subject === subject) this.live.delete(id);
    }
  }
}
```

```ts
// file: app.module.ts
import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';
import { MemoryRefreshTokenStore } from './memory-refresh-store';

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        jwt: {
          secret: process.env.JWT_SECRET as string,
          issuer: 'https://api.example.com',
          audience: 'example-api',
          refreshToken: { secret: process.env.JWT_REFRESH_SECRET as string },
        },
        refreshTokenStore: new MemoryRefreshTokenStore(), // an instance is used as given; a class is resolved by Nest
      },
    }),
  ],
})
export class AppModule {}
```

## Using it

```ts
// file: session.service.ts
import { Injectable } from '@nestjs/common';
import { NeioreAuthService } from '@neiore/core';

@Injectable()
export class SessionService {
  constructor(private readonly auth: NeioreAuthService) {}

  issue(userId: string, roles: string[]) {
    return this.auth.generateTokens({ sub: userId, roles }); // { accessToken, refreshToken }
  }

  refresh(refreshToken: string) {
    // The callback reloads claims so role changes take effect at the next rotation.
    return this.auth.refreshTokens(refreshToken, (claims) => ({
      ...claims,
      roles: this.rolesOf(claims.sub),
    }));
  }

  revoke(refreshToken: string) {
    return this.auth.revokeRefreshToken(refreshToken);
  }

  private rolesOf(_userId: string): string[] {
    return ['user']; // look the roles up in your database
  }
}
```

Without the callback, rotation copies the claims of the old token. The callback must keep the same `sub`; a different subject is refused.

## What happens in each case

| Case                                         | Result                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Valid token, store configured                | Old token consumed, new pair issued in the **same family**, same absolute session end      |
| The same token presented again               | `401`; the family is revoked, so the legitimate successor stops working too (assume theft) |
| Two simultaneous refreshes of one token      | At most one succeeds                                                                       |
| Token revoked with `revokeRefreshToken`      | `401` on refresh                                                                           |
| Absolute session over                        | `401`, however fresh the token looks                                                       |
| Token of subject A, record of subject B      | Treated as unknown: `401`                                                                  |
| `store()` fails while issuing                | `503`, no tokens, the caller's old token is **not** consumed (retry works)                 |
| `consume()` fails                            | `503`, no replacement token is returned                                                    |
| `revoke()` fails                             | `503`: revocation is never reported as done when it was not                                |
| `revokeFamily()` fails during reuse handling | Still `401`; the replay never succeeds                                                     |

Store errors are not forwarded: a client never sees connection strings, addresses or SQL.

## Who is responsible for what

| Concern                                                                   | Neiore | Your application | Your store adapter |
| ------------------------------------------------------------------------- | ----------- | ---------------- | ------------------ |
| Signing and verifying refresh tokens (HS256, `jti`, `fid`, `session_exp`) | ✔           |                  |                    |
| Deciding when to call `store`, `consume`, `revoke`, `revokeFamily`        | ✔           |                  |                    |
| Rotation, reuse detection, absolute session end                           | ✔           |                  |                    |
| Verifying the user's credentials before issuing tokens                    |             | ✔                |                    |
| Reloading claims at rotation (`transform` callback)                       | calls it    | ✔                |                    |
| Exposing the HTTP endpoints that issue, refresh and revoke tokens         |             | ✔                |                    |
| Persisting records, expiring old ones                                     |             |                  | ✔                  |
| Atomic `consume` across instances                                         |             |                  | ✔                  |
| Keeping store errors free of secrets                                      |             |                  | ✔                  |

## Lifecycle of the store methods

| Method                                                                            | Called by Neiore when                                                                                 | Must return / do                                                                                        | If it throws                                                          |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `store(tokenId, subject, expiresAtSeconds, familyId?)`                            | A refresh token is issued (`generateTokens`, and each rotation, **before** the old token is consumed) | `void`. Record the token as active until `expiresAtSeconds`                                             | `503`; no tokens are returned                                         |
| `consume(tokenId, subject)`                                                       | A token is presented to `refreshTokens()`, after the new pair was issued                              | `boolean`: `true` for exactly one caller; `false` when unknown, other subject, used, revoked or expired | `503`; the replacement is discarded and not returned                  |
| `revoke(tokenId, subject)`                                                        | `revokeRefreshToken()` is called, or Neiore discards a token it just issued                           | `void`. Idempotent for unknown ids                                                                      | `503` for `revokeRefreshToken`; ignored (best effort) when discarding |
| `revokeFamily(familyId, subject)` (optional in tests, **required in production**) | `consume` returned `false` (reuse suspected)                                                          | `void`. Invalidate every token with that family id                                                      | Ignored; the request is still `401`                                   |

Order inside `refreshTokens(token, transform?)`: verify the token → run `transform` → issue the new pair (calls `store`) → `consume` the old
token → return the pair. A failure before `consume` never burns the caller's token.

## Revocation and access tokens

`revokeRefreshToken(token)` revokes **one refresh token** in your store. It does **not** invalidate access tokens that were already issued:
access tokens are verified statelessly (signature, expiry, issuer, audience) and the store is never consulted for them. After a revocation the
access token keeps working until its `exp` (default 15 minutes). If you need immediate cut-off, keep access tokens short-lived and make your
`UserResolver` reject disabled users (it runs on every request). To end a whole session, revoke the family in your store
(`revokeFamily` is what Neiore itself calls on reuse; Neiore exposes no public method that revokes a family on demand).

## Troubleshooting refresh tokens

| Symptom                                                                    | Cause                                                                           | Action                                                                                                                                              |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `401 Refresh token has already been used or revoked` right after a refresh | The client used an old refresh token (or two tabs raced); the family is revoked | The client must store the newest refresh token and serialise refreshes; the application must establish the identity again before issuing new tokens |
| `503` when issuing                                                         | `store()` threw                                                                 | Fix the store; nothing was issued                                                                                                                   |
| Replay of a refresh token works                                            | No store is configured (stateless mode)                                         | Configure `refreshTokenStore`                                                                                                                       |
| Application refuses to start in production                                 | Store lacks `revokeFamily`, or no store and no `allowStatelessRefresh`          | See the production requirements below                                                                                                               |
| A revoked session can still call the API                                   | Access token is still valid                                                     | Expected; see above                                                                                                                                 |

Runnable example: `examples/13-refresh-token-integration` and `examples/15-complete-application` in the `neiore-examples` repository.

## Production requirements

1. A shared, persistent store with an atomic `consume`, **including `revokeFamily`** (the module refuses to start in production without it).
2. Or, as an explicit and documented exception, `allowStatelessRefresh: true` knowing that refresh tokens are replayable until they expire.
3. A refresh secret different from the access secret, stored in a secret manager.
4. Expire records in your store at `expiresAtSeconds` so it does not grow forever.
