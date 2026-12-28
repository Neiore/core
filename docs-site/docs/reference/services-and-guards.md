---
title: Services, guards and functions
sidebar_position: 3
---

## `NeioreAuthService`

| Member | Description |
| --- | --- |
| `generateTokens(payload)` | `{ accessToken, refreshToken? }`; `payload.sub` required |
| `verifyRefreshToken(token)` | Claims, or `UnauthorizedException`. Does **not** consult the store |
| `refreshTokens(token, transform?)` | Rotate; `transform` may reload claims |
| `revokeRefreshToken(token)` | Needs a store |
| `refreshRotationMode` | `'single-use'` or `'stateless'` |
| `getDefaultStrategy()` | Name of the default strategy |
| `isGlobalAuthEnabled()` | `authentication.globalGuard` |
| `isAuthorizationEnabled()` | `authorization.enabled` |
| `getConfig()` | Validated configuration; contains secrets |

## `AuthorizationService`

| Member | Description |
| --- | --- |
| `can`, `assertCan`, `createAbility` | [Programmatic checks](../authorization/programmatic-checks.md) |

Its other public methods are used by the guard and are not needed by applications.

## Guards

| Guard | Use |
| --- | --- |
| `NeioreAuthGuard` | `@UseGuards` for per-route authentication |
| `AuthorizationGuard` | `@UseGuards(NeioreAuthGuard, AuthorizationGuard)` |

## Functions and tokens

| Export | Description |
| --- | --- |
| `generateSecret(bytes = 32)` | Random base64url secret |
| `validateConfig(config)` | Validate and apply defaults |
| `NEIORE_MODULE_CONFIG` | Injection token |
| `NeiorePassportStrategy` | Also in [the extension entry point](../advanced/extension-api.md) |
