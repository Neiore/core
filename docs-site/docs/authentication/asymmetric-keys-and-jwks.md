---
title: Asymmetric keys and JWKS
sidebar_position: 3
---

Supported: `RS256/384/512`, `ES256/384/512`, `PS256/384/512`. Prefer asymmetric keys when several services verify the same tokens: only the issuer holds the private key.

## Static keys

<Sample file="keys/rs256.module.ts" />

Without `privateKey` the application can verify but not issue tokens.

## Keys from a JWKS endpoint

<Sample file="keys/jwks.module.ts" />

Startup requires HTTPS (plain HTTP only for loopback addresses), no user or password in the URL, both `issuer` and `audience`, and an asymmetric algorithm.

## Caching and rotation

- The key is selected by the token's `kid` and cached for **10 minutes** (up to 5 keys).
- An unknown `kid` triggers a fetch, so a new key is picked up without a restart.
- Fetches are limited to **10 per minute**, so random `kid` values cannot flood the key server.
- A removed key can keep working until its cache entry expires.

**To rotate safely:** publish the new key, then sign with it, and remove the old one only after the cache window and your token lifetime have passed.

## When the endpoint misbehaves

| Situation | Result |
| --- | --- |
| Connection refused, DNS failure, timeout (`jwksTimeoutMs`) | `401` |
| HTTP error, invalid JSON, empty key set | `401` |
| Unusable or symmetric (`oct`) key | `401` |
| Unknown `kid` or wrong signature | `401` |

There is no fallback to another key source, and nothing about the endpoint appears in the response. The next request succeeds once the endpoint recovers.
