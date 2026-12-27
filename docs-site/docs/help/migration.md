---
title: Migrating from the earlier 1.0.0 build
sidebar_label: Migration
sidebar_position: 4
---

Between **2026-12-12 21:44 UTC and 2026-12-13 16:52 UTC** an earlier build of `@neiore/core` carried the version `1.0.0` on npm. It was
unpublished. This guide is for anyone who installed that build. If you did not, you can ignore it.

> **Version note.** npm does not allow a name and version that were once published to be published again, so this content ships as the
> major version **2.0.0**, not as a second `1.0.0`.

The lists below come from comparing the published `1.0.0` files with the 2.0.0 source.

## Renamed (no aliases)

| 1.0.0 | 2.0.0 |
| --- | --- |
| `AuthModule` | `NeioreModule` |
| `AuthService` | `NeioreAuthService` |
| `AuthGuard` | `NeioreAuthGuard` |
| `AuthStrategy` | `NeioreAuthStrategy` |
| `AuthXPassportStrategy` | `NeiorePassportStrategy` |
| `AuthModuleConfig` | `NeioreModuleConfig` |
| `AuthModuleOptions` | `NeioreModuleOptions` |
| `AuthModuleAsyncOptions` | `NeioreModuleAsyncOptions` |
| `AUTH_MODULE_CONFIG` | `NEIORE_MODULE_CONFIG` |

## Removed

| Area | Removed |
| --- | --- |
| Social and OAuth helpers | `SocialProviderConfig`, `OAuthProfile`, `buildOAuthIdentity`, `fetchJsonProfile`, `getProviderCredentials`, and the `google`, `facebook` and `x` strategies and `AuthStrategy` values |
| OAuth state | `StateStoreConfig`, `StateStoreFactory`, `StateStoreSource`, `PassportStateStore`, `CookieStateStore`, `CookieStateOptions`, `ServerStateStore`, `ServerStateOptions`, `OAuthStateBackend`, `InMemoryStateBackend`, `RedisStateBackend`, `STATE_CONTEXT` |
| Storage adapters | `PostgresRefreshTokenStore` and its options, `PgQueryable`, `refreshTokenTableSql`, `refreshTokenBackfillSql`, `refreshTokenDropFamilySql`, `RedisRefreshTokenStore` and its options, `RedisEvalClient`, `RedisLikeClient`, `resolveStateStore` |
| Tenancy | `TenancyConfig`, `TenantResolver`, `AuthorizationService.resolveTenant`, the `tenant` property of the authorization, ability and resource-load contexts, and the `tenantScoped` and `tenantProperty` resource options |
| Configuration keys | `authentication.social`, `authentication.stateStore`, `authentication.stateCookie`, `authorization.tenancy` |

Unknown configuration keys are rejected at startup, so a leftover key is reported immediately.

## Dependencies and supported versions

- NestJS 10 is no longer supported. 2.0.0 declares NestJS 11 and 12.
- `@nestjs/common`, `@nestjs/core`, `@nestjs/passport`, `passport`, `@casl/ability`, `reflect-metadata` and `rxjs` moved from
  `dependencies` to `peerDependencies`.
- `passport-google-oauth20`, `passport-facebook` and `passport-oauth2` are no longer installed.
- `@types/passport` and `@types/passport-jwt` are now installed.

## Behaviour changes

| Situation | 1.0.0 | 2.0.0 |
| --- | --- | --- |
| Your strategy or `UserResolver` throws a non-HTTP error | `401` | `500`, logged with credentials redacted |
| `UserResolver` returns a truthy value that is not an object | accepted | `401` |
| `userResolver` given as an instance | rejected at startup | accepted |
| A `resolver` finds nothing, or the request value named by `@Resource` is missing | rules ran without a resource | `404`, unless `optional: true` |
| A loader or resolver returns a non-object | passed to the rules | `403` |
| The refresh-token store fails in `store()` or `revoke()` | the store's error propagated | `503` |
| A custom strategy without `authenticate()` | registered | startup error |
| A custom strategy class | instantiated by Neiore | taken from your container when registered as a provider |
| A request- or transient-scoped strategy or resolver class | not reported | startup error |
| JWKS request timeout | library default | 5 s (`jwt.jwksTimeoutMs`) |

## Steps

1. Rename the imports in the first table.
2. Remove the deleted options from your configuration.
3. If you used a removed helper, add your own Passport strategy ([custom strategies](../authentication/custom-strategies.md)) or implement
   `RefreshTokenStore` ([refresh tokens](../authentication/refresh-tokens.md)). Scope tenant data inside your own loaders and policies.
4. Add `optional: true` to resources that may legitimately be absent.
5. Register class strategies and resolvers as providers in one of your modules.
