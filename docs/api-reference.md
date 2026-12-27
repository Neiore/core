# API reference

Every public export of `@neiore/core` and `@neiore/core/extension`, version 2.0.0. Anything not listed here is internal.

## Module and services

| Export | Signature and behaviour |
| --- | --- |
| `NeioreModule` | `forRoot(config, options?)` and `forRootAsync(options)`. `options.isGlobal` defaults to `true` |
| `NeioreModuleOptions` | `{ isGlobal?: boolean }` |
| `NeioreModuleAsyncOptions` | `{ isGlobal?, imports?, inject?, useFactory }`; `useFactory` returns the configuration or a promise of it |
| `NeioreAuthService` | Token service, below |
| `TokenPair` | `{ accessToken: string; refreshToken?: string }` |
| `AuthorizationService` | Programmatic authorization, below |

### `NeioreAuthService`

| Member | Behaviour |
| --- | --- |
| `generateTokens(payload: JwtPayload): Promise<TokenPair>` | Signs an access token, and a refresh token when `jwt.refreshToken` is set. `payload.sub` is required |
| `verifyRefreshToken(token): Promise<JwtPayload>` | `401` when invalid, expired or not a refresh token. Does not consult the store |
| `refreshTokens(token, transform?): Promise<TokenPair>` | Rotates. `transform` may reload claims and must keep `sub`. See [refresh-tokens.md](./refresh-tokens.md) |
| `revokeRefreshToken(token): Promise<void>` | Needs `refreshTokenStore`, otherwise throws |
| `refreshRotationMode` | `'single-use'` with a store, otherwise `'stateless'` |
| `getConfig()` | The validated configuration. It contains secrets: never log or return it |
| `isGlobalAuthEnabled()`, `isAuthorizationEnabled()`, `getDefaultStrategy()` | Values from the validated configuration |

### `AuthorizationService`

| Member | Behaviour |
| --- | --- |
| `can(user, action, subject, context?): Promise<boolean>` | Uses the CASL ability of the user |
| `assertCan(user, action, subject, context?): Promise<void>` | Throws `InsufficientPermissionsException` (`403`) when `can` is false |
| `createAbility(user, context?): Promise<AnyAbility>` | From your `abilityFactory` in `casl` mode, otherwise an ability that denies everything. Cached per request and user when `context.request` is given |
| `evaluateRules(user, options, context): Promise<boolean>` | Evaluates `@Authorize` options |
| `evaluateRule(user, rule, context): Promise<boolean>` | Evaluates one rule |
| `evaluatePolicy(policy, context): Promise<boolean>` | `true` only when the policy returns `true` |
| `resolveResource(options, context, load): Promise<unknown>` | Loads the resource described by `@Resource` options |
| `toSubject(type, resource): unknown` | Builds the CASL subject from a type and an entity, on a copy of the entity |

## Guards

`NeioreAuthGuard` authenticates and attaches `request.user`. `AuthorizationGuard` evaluates the decorators; it throws `401` when there is no
user and allows everything when `authorization.enabled` is `false`. The module also registers global forms of both.

## Decorators

| Decorator | Signature |
| --- | --- |
| `Public` | `Public()` |
| `UseStrategy` | `UseStrategy(...names: string[])` |
| `CurrentUser` | Parameter decorator `CurrentUser(property?: string)` |
| `AllowAuthenticated` | `AllowAuthenticated()` |
| `Roles` | `Roles(...roles: string[])`: any of |
| `Permissions` | `Permissions(...permissions: string[])`: all of |
| `CheckAbility` | `CheckAbility(...requirements: AbilityRequirement[])`: all of |
| `Authorize` | `Authorize(options: AuthorizationOptions)` |
| `Policy` | `Policy(...policies: PolicyRef[])`: all of |
| `Resource` | `Resource(options: ResourceOptions)` |

Each decorator is read from the handler first, then the controller; the first one found is used and they are not merged.

## Interfaces you implement

| Interface | Methods |
| --- | --- |
| `UserResolver<TIdentity, TUser>` | `resolve(identity)`: the user, or `null`/`undefined` to reject |
| `AbilityFactory<TUser>` | `createForUser(user, context?)`: a CASL ability, or a promise of it |
| `AuthorizationPolicy<TUser, TResource>` | `evaluate(context)`: `boolean` or a promise of it |
| `ResourceLoader` | `load(id, executionContext, load?)` |
| `ResourceResolver` | `resolve(executionContext, load?)` |
| `RefreshTokenStore` | `store`, `consume`, `revoke`, and `revokeFamily` (required in production) |

## Configuration

`NeioreModuleConfig`, `AuthenticationConfig`, `AuthorizationConfig`, `JwtConfig` and `JwtTokenConfig` are described in
[configuration.md](./configuration.md). `JwtAlgorithm` is one of `HS256`, `HS384`, `HS512`, `RS256`, `RS384`, `RS512`, `ES256`, `ES384`,
`ES512`, `PS256`, `PS384`, `PS512`.

| Export | Behaviour |
| --- | --- |
| `validateConfig(config)` | Validates and returns a copy with defaults recorded; throws on an invalid configuration |
| `NEIORE_MODULE_CONFIG` | Injection token of the validated configuration |
| `generateSecret(bytes = 32): string` | Random base64url string from `crypto.randomBytes`; `bytes` must be an integer of at least 32 |

## Types

| Type | Meaning |
| --- | --- |
| `AuthenticatedUser` | `{ id; roles?; permissions?; [key: string]: unknown }` |
| `AuthRequest` | Minimal request shape: `user`, `params`, `query`, `body`, `headers` |
| `JwtPayload` | `sub` (required), `iat`, `exp`, `iss`, `aud` and other claims |
| `NeioreAuthStrategy` | Enum: `JWT = 'jwt'`, `CUSTOM = 'custom'` |
| `AuthorizationMode` | Enum: `CASL = 'casl'`, `CUSTOM = 'custom'` (CASL not used) |
| `DefaultBehavior` | `'deny' \| 'allow-authenticated'` |
| `AuthenticationContext` | Type `{ user, strategy, token?, profile? }` |
| `AuthorizationContext<TUser, TResource>` | `{ user, request, resource?, action?, subject?, ability? }`, passed to policies |
| `AuthorizationCondition` | Flat map of literals; `'$user.path'` refers to the user. Compared for equality |
| `AuthorizationRule` | `{ role?, permission?, action?, subject?, condition? }` |
| `AuthorizationOptions` | A rule plus `anyOf?` and `allOf?` |
| `AbilityContext` | `{ request?: AuthRequest }` |
| `AbilityRequirement` | `{ action: string; subject: string \| class }` |
| `PolicyRef` | A policy class or instance |
| `ResourceOptions` | `{ source, property?, loader?, allowUntrustedInput?, optional? }` or `{ resolver, optional? }` |
| `ResourceLoadContext` | `{ user }`, passed to loaders and resolvers |
| `CustomStrategyRegistration` | `{ name, strategy }` or `{ name, factory }` |
| `StrategyFactoryContext` | `{ userResolver? }` |
| `PassportStrategyLike` | An object with `authenticate` |
| `StrategyMetadata` | `{ name: string; enabled: boolean }` |

## Exceptions

All extend `HttpException` and accept an optional message. Neiore itself throws only `InsufficientPermissionsException`; the others are for
your code. See [errors-and-responses.md](./errors-and-responses.md#public-exception-classes).

| Class | Status |
| --- | --- |
| `AuthenticationRequiredException` | 401 |
| `AuthenticationFailedException` | 401 |
| `InvalidTokenException` | 401 |
| `AuthorizationDeniedException` | 403 |
| `InsufficientPermissionsException` | 403 |

## Extension entry point: `@neiore/core/extension`

For writing custom strategies.

| Export | Behaviour |
| --- | --- |
| `NeiorePassportStrategy(Strategy, name?, callbackArity?)` | Replacement for `PassportStrategy` that does not register on the global Passport instance |
| `finalizeIdentity(identity, resolver?)` | Runs the resolver on an identity; `401` when the result is not an object |
| `asStrategyOptions<T>(options)` | Casts an options object to a Passport library's option type |
| `claimList(value)` | Normalises a role or permission claim to a list of strings |

It also re-exports the types `CustomStrategyRegistration`, `StrategyFactoryContext`, `PassportStrategyLike`, `UserResolver` and
`AuthenticatedUser`.
