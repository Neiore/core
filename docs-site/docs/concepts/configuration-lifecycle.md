---
title: Configuration lifecycle
sidebar_position: 2
---

## When configuration is read and validated

| Form | Evaluated | How an error appears |
| --- | --- | --- |
| `forRoot(config)` | When the file containing it is imported | `forRoot()` throws before Nest starts |
| `forRootAsync({ useFactory })` | During bootstrap; the factory may be async | The bootstrap promise rejects |

Both use the same validation and the same message format: `Configuration validation failed: <option> …`.

:::caution
`forRoot` reads `process.env` at import time. If your environment is loaded later (for example by a configuration module), use `forRootAsync`.
:::

## What is validated

- Unknown keys anywhere are errors, so typos do not pass silently.
- Secrets have at least 32 characters and at least 5 distinct ones.
- The refresh secret differs from the access secret.
- `jwksUri` uses HTTPS (plain HTTP only for loopback), has no credentials, and comes with `issuer` and `audience`.
- Strategy names are unique and not reserved; the default strategy exists.
- With `NODE_ENV=production`, [stricter rules](../advanced/production-checklist.md) apply.

## Defaults

| Option | Default |
| --- | --- |
| `authentication.defaultStrategy` | `jwt` |
| `authentication.globalGuard` | `false` |
| `authorization.enabled` | `false` |
| `authorization.globalGuard` | `false` |
| `authorization.mode` | `casl` |
| `authorization.defaultBehavior` | `deny` |
| `jwt.algorithm` | `HS256` |
| Access token lifetime | `15m` |
| `jwt.clockTolerance` | `0` seconds |
| `jwt.jwksTimeoutMs` | `5000` |
| Refresh token lifetime / session limit | `7d` / `30d` |

## Reading it at runtime

`NeioreAuthService.getConfig()` returns the validated object. **It contains your secrets**: never log or serialise it. `validateConfig()` is also exported if you want to test a configuration on its own.

Classes and instances you pass (resolvers, stores, factories) are used as given, never cloned.
