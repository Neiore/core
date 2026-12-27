---
title: Configuration reference
sidebar_label: Configuration
sidebar_position: 1
---

```ts
NeioreModule.forRoot(config: NeioreModuleConfig, options?: { isGlobal?: boolean })
NeioreModule.forRootAsync({ imports?, inject?, useFactory, isGlobal? })

interface NeioreModuleConfig {
  authentication?: AuthenticationConfig;
  authorization?: AuthorizationConfig;
}
```

## `authentication`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `jwt` | `JwtConfig` | none | Required when the default strategy is `jwt` and `globalGuard` is on |
| `globalGuard` | `boolean` | `false` | Authenticate every route |
| `defaultStrategy` | `string` | `'jwt'` | `jwt` or a registered name |
| `userResolver` | class or instance | none | [UserResolver](../authentication/user-resolver.md) |
| `strategies` | `CustomStrategyRegistration[]` | none | [Custom strategies](../authentication/custom-strategies.md) |
| `refreshTokenStore` | class or instance | none | [Store contract](../authentication/refresh-tokens.md) |
| `allowStatelessRefresh` | `boolean` | `false` | Production exception for running without a store |

## `authentication.jwt`

| Option | Default | Description |
| --- | --- | --- |
| `algorithm` | `HS256` | `HS*`, `RS*`, `ES*`, `PS*` (256, 384, 512) |
| `secret` | none | Required for `HS*`; 32+ characters |
| `publicKey` | none | PEM; for asymmetric verification |
| `privateKey` | none | PEM; to issue asymmetric tokens |
| `jwksUri` | none | Asymmetric only; needs `issuer` and `audience` |
| `jwksTimeoutMs` | `5000` | Integer, 100 to 30000 |
| `issuer` | none | Verified and set on tokens |
| `audience` | none | Verified and set on tokens |
| `allowMissingIssuerAudience` | `false` | Production exception |
| `clockTolerance` | `0` | Seconds, 0 to 300 |
| `expiresIn` | `'15m'` | Access token lifetime |
| `accessToken` | none | `{ secret, expiresIn? }` override; `secret` is required inside it |
| `refreshToken` | none | `{ secret, expiresIn?, absoluteExpiresIn? }`; defaults `7d`, `30d` |

## `authorization`

| Option | Default | Description |
| --- | --- | --- |
| `enabled` | `false` | Evaluate authorization |
| `globalGuard` | `false` | On every route; needs `enabled` |
| `mode` | `'casl'` | `'casl'` or `'custom'` (no CASL) |
| `defaultBehavior` | `'deny'` | or `'allow-authenticated'` |
| `abilityFactory` | none | Class or instance with `createForUser` |
