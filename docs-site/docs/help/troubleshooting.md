---
title: Troubleshooting
sidebar_position: 1
---

## The application does not start

| Message mentions | Fix |
| --- | --- |
| `is not a known option` | Misspelt option; see the [reference](../reference/configuration.md) |
| `at least 32 characters`, `weak`, `placeholder` | Use `generateSecret()` |
| `issuer` and `audience` required | Set both |
| `refreshTokenStore` / `revokeFamily` | [Implement the store](../authentication/refresh-tokens.md) |
| `reserved strategy name`, `already used` | Choose another name |
| `defaultStrategy … does not match` | Register it or correct the name |
| `Neiore could not create …`, `Nest can't resolve dependencies` | [Register the class as a provider](../advanced/dependency-injection.md) |
| `ERR_REQUIRE_ESM` with NestJS 12 | Node 22.12+ and TypeScript 6+ |

## Requests are rejected

**Every request is 401.** Check the header is `Authorization: Bearer <token>`; that secret, `issuer`, `audience` and algorithm match the signer; that the token has `exp` and `sub`; and that your resolver returns an object.

**Every route is 403.** With the global guard each route needs a rule. Add `@AllowAuthenticated()`, `@Roles()` and so on.

**403 although the user has the role.** Look at `request.user.roles`. A resolver replaces the identity, so token claims you did not copy are gone.

**Ownership is not enforced.** A conditional CASL rule needs [`@Resource`](../authorization/resources.md).

**The loader is never called.** The route has only `@Roles` or `@Permissions`.

**My custom strategy is ignored.** Add `@UseStrategy('name')` or set `defaultStrategy`.

**401 after rotating JWKS keys.** Publish new keys before signing with them.

**401 "already used" after refreshing.** The client sent an old token, or two tabs raced. Serialise refreshes.

**A revoked user still has access.** The access token is valid until it expires. Reject disabled users in your resolver.

## Server errors

**500** means your own resolver, loader, policy, factory or strategy threw a non-HTTP error. The server log has the cause.

**503** means your refresh store failed.

## Types

**`Index signature for type 'string' is missing`**: see [TypeScript](../advanced/typescript.md).

## Duplicate packages

Strange injection errors can mean two copies of Nest or Passport: run `npm ls @nestjs/common passport`.
