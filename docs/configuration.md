# Configuration reference

`NeioreModule.forRoot(config)` and `NeioreModule.forRootAsync({ useFactory })` take an `NeioreModuleConfig`. The configuration is validated before the application serves requests (see [Configuration lifecycle](#configuration-lifecycle)): a typo, a weak secret or an unsafe combination stops startup with a message naming the option. Classes and
instances you pass (resolvers, stores, ability factories) are used as given and never cloned.

Legend: **required** (when the feature is used), _optional_, **production** (enforced only when `NODE_ENV=production`).

```ts
interface NeioreModuleConfig {
  authentication?: AuthenticationConfig;
  authorization?: AuthorizationConfig;
}
```

## `authentication`

| Option                  | Type                               | Status                                                                  | Meaning                                                                                         |
| ----------------------- | ---------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `jwt`                   | `JwtConfig`                        | **required** when the default strategy is `jwt` and `globalGuard` is on | Token verification and issuing, below                                                           |
| `globalGuard`           | `boolean`                          | _optional_ (default `false`)                                            | Register the authentication guard for every route. Opt routes out with `@Public()`              |
| `defaultStrategy`       | `string`                           | _optional_ (default `jwt`)                                              | Strategy used by routes without `@UseStrategy()`. Must be `jwt` or a registered custom strategy |
| `userResolver`          | class or instance with `resolve()` | _optional_                                                              | Maps the verified identity to your user. See [user-resolver.md](./user-resolver.md)             |
| `strategies`            | `CustomStrategyRegistration[]`     | _optional_                                                              | Your own Passport strategies. See [custom-strategies.md](./custom-strategies.md)                |
| `refreshTokenStore`     | class or instance                  | _optional_; **production** when refresh tokens are on                   | Persistence for single-use rotation. See [refresh-tokens.md](./refresh-tokens.md)               |
| `allowStatelessRefresh` | `boolean`                          | _optional_                                                              | **production** exception: accept refresh tokens without a store (replayable until expiry)       |

### `authentication.jwt`

| Option                       | Status                                                                    | Meaning                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `algorithm`                  | _optional_, default `HS256`                                               | `HS256/384/512`, `RS256/384/512`, `ES256/384/512`, `PS256/384/512`. `none` is refused. The verifier accepts exactly this algorithm                                           |
| `secret`                     | **required** for `HS*`                                                    | HMAC secret, at least 32 characters with at least 5 distinct characters. In production, known placeholders (`changeme…`, `your-secret…`, simple runs) are refused            |
| `publicKey`                  | one of `publicKey` / `jwksUri` for `RS*/ES*/PS*`                          | PEM public key used to verify                                                                                                                                                |
| `privateKey`                 | _optional_                                                                | PEM private key; only needed to **issue** tokens with an asymmetric algorithm                                                                                                |
| `jwksUri`                    | one of `publicKey` / `jwksUri`                                            | JWKS endpoint. HTTPS only (plain HTTP only for loopback), no credentials in the URL. Requires `issuer` and `audience`. Not allowed with `HS*`                                |
| `jwksTimeoutMs`              | _optional_, default `5000`                                                | Timeout of each JWKS request, integer 100–30000                                                                                                                              |
| `issuer`                     | _optional_; **production** (with `audience`); **required** with `jwksUri` | Verified on every token and set on issued tokens                                                                                                                             |
| `audience`                   | _optional_; **production** (with `issuer`); **required** with `jwksUri`   | Same, for `aud`                                                                                                                                                              |
| `allowMissingIssuerAudience` | _optional_                                                                | **production** exception that lets issuer/audience be missing (any token signed by the same key is then accepted)                                                            |
| `clockTolerance`             | _optional_, default `0`                                                   | Seconds of clock skew accepted on `exp`/`nbf`; at most `300`                                                                                                                 |
| `expiresIn`                  | _optional_, default `15m`                                                 | Access-token lifetime (`'15m'`, `'1h'`, or seconds)                                                                                                                          |
| `accessToken`                | _optional_                                                                | `{ secret, expiresIn? }` override for access tokens (`secret` is required inside it)                                                                                                                        |
| `refreshToken`               | _optional_                                                                | Turns refresh tokens on: `{ secret, expiresIn?, absoluteExpiresIn? }`. The secret must differ from the access secret and is checked like it. Refresh tokens are always HS256 |

Defaults: refresh token `expiresIn` is `7d`, `absoluteExpiresIn` is `30d`.

## `authorization`

| Option            | Type                                     | Status                      | Meaning                                                                   |
| ----------------- | ---------------------------------------- | --------------------------- | ------------------------------------------------------------------------- |
| `enabled`         | `boolean`                                | _optional_                  | Turn the authorization guard on                                           |
| `globalGuard`     | `boolean`                                | _optional_                  | Register it for every route (needs `enabled`; default `false`)                             |
| `mode`            | `'casl' \| 'custom'`                     | _optional_ (default `casl`) | `custom` disables CASL; roles, permissions, rules and policies still work |
| `defaultBehavior` | `'deny' \| 'allow-authenticated'`        | _optional_ (default `deny`) | What a route without any rule does                                        |
| `abilityFactory`  | class or instance with `createForUser()` | _optional_                  | Builds the CASL ability of a user. Without it every CASL check denies     |

## Configuration lifecycle

| Form                                        | When the configuration is evaluated                                                                          | When it is validated            | How an error appears                                                                                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `NeioreModule.forRoot(config)`              | When the expression is evaluated, i.e. when the module file that contains it is **imported**                 | Immediately, inside `forRoot()` | `forRoot()` throws `Error('Configuration validation failed: …')` while the module is defined, before Nest bootstraps |
| `NeioreModule.forRootAsync({ useFactory })` | When Nest creates the module's providers during bootstrap (the factory may be async and may inject services) | Right after the factory returns | The bootstrap promise (`NestFactory.create`, `Test…compile()`) rejects with the same message                         |

Because `forRoot()` runs at import time, code such as `process.env.JWT_SECRET` inside it is read when the file is first imported. Use
`forRootAsync` when the values come from an injected service. The `NODE_ENV=production` rules are evaluated at that same moment.

**User-provided versus effective configuration.** `validateConfig()` (also exported) returns a _new_ object: your values plus these defaults:

| Option                           | Default recorded by validation |
| -------------------------------- | ------------------------------ |
| `authentication.defaultStrategy` | `jwt`                          |
| `authentication.globalGuard`     | `false`                        |
| `authorization.enabled`          | `false`                        |
| `authorization.globalGuard`      | `false`                        |
| `authorization.mode`             | `casl`                         |
| `authorization.defaultBehavior`  | `deny`                         |

Other defaults are applied where the value is used and are **not** written into the validated object: access-token lifetime `15m`,
algorithm `HS256`, `clockTolerance` `0`, `jwksTimeoutMs` `5000`, refresh `expiresIn` `7d` and `absoluteExpiresIn` `30d`.

**Reading the configuration at run time.** `NeioreAuthService.getConfig()` returns the validated object. It contains secrets and keys, so
never log or serialise it as is. Neiore does not offer a sanitised view of the effective configuration.

**Finding problems at start-up.** Every validation error names the option (`authentication.jwt.secret …`). Unknown option names are
errors, not ignored. Wrap `NestFactory.create` in a start-up script that exits non-zero so a deployment fails fast.

## Production checklist

With `NODE_ENV=production` the module refuses to start unless:

1. `jwt.issuer` and `jwt.audience` are set (or `allowMissingIssuerAudience: true`, a documented exception);
2. secrets are strong and not recognisable placeholders;
3. refresh tokens have a `refreshTokenStore` that implements `store`, `consume`, `revoke` **and `revokeFamily`** (or `allowStatelessRefresh: true`).

Also decide on your own: where secrets come from (a secret manager, not source control), TLS termination, and an atomic, shared
refresh-token store when you run more than one instance.

## Async configuration

```ts
NeioreModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    authentication: { globalGuard: true, jwt: { secret: config.getOrThrow('JWT_SECRET') } },
  }),
});
```

The factory result is validated exactly like `forRoot`.
