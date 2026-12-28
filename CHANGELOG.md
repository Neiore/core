# Changelog

All notable changes to `@neiore/core` are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.0.0]

### Scope

Neiore is a database-agnostic authentication and authorization library for NestJS. It verifies identities (JWT, JWKS, your own Passport strategies), maps them to your application's users through `UserResolver`, provides refresh-token primitives over a store you implement, and enforces authorization (roles, permissions, CASL, policies, resource loading). Your application owns its users, storage and sign-in flows.

### Changed (BREAKING)

- The root module class `AuthModule` is renamed **`NeioreModule`** (same `forRoot`/`forRootAsync` API, no alias). Related names are renamed with it, without aliases: `AuthModuleConfig` → `NeioreModuleConfig`, `AuthModuleAsyncOptions` → `NeioreModuleAsyncOptions`, `AuthModuleOptions` → `NeioreModuleOptions`, `ValidatedAuthModuleConfig` → `ValidatedNeioreModuleConfig`, `AUTH_MODULE_CONFIG` → `NEIORE_MODULE_CONFIG`, `AuthGuard` → `NeioreAuthGuard`, `AuthService` → `NeioreAuthService`, `AuthStrategy` → `NeioreAuthStrategy`.
- **Required resources:** a `@Resource` whose loader or resolver returns `null`/`undefined`, or whose request value is missing, now answers `404 Resource not found`. Loaders and resolvers follow the same contract. Previously a resolver that found nothing let the rules run with no resource. Use `@Resource({ ..., optional: true })` to keep that behaviour explicitly; the rules still decide and a condition on the resource still denies.
- **Application component failures:** an error that is not an `HttpException`, thrown by a policy, ability factory, resource loader/resolver or `UserResolver`, is logged on the server (credentials redacted, stack included) and answered with a generic `500`. It is never turned into a `403`, a `401` or a success. An `HttpException` keeps its status and body. Previously an error thrown by a `UserResolver` or strategy answered `401`.
- **Class strategies and resolvers use your application container:** a class given as `authentication.strategies[].strategy` or `authentication.userResolver` is taken from your application's Nest container when you registered it as a provider, so it can inject your services, repositories and configuration. A class that cannot be built stops startup with a message naming it and telling you to register it in `providers`. Request- and transient-scoped classes are refused at startup. Factory and instance forms are unchanged.
- The public and `/extension` surfaces now contain only authentication and authorization primitives (the list is in `docs/api-reference.md`). `ResourceLoadContext` carries only `user`. Unknown configuration keys are rejected at startup.

### Removed (BREAKING)

- Exports, configuration keys and runtime dependencies of the earlier 1.0.0 build that are not authentication or authorization primitives. The full list is in [docs/migration-1-to-1.md](./docs/migration-1-to-1.md).
- NestJS 10 is no longer supported.

### Fixed

- A `UserResolver` **instance** with `resolve()` was rejected by configuration validation (inverted check). Classes and instances are now accepted; anything else fails at startup.
- A resolver returning a non-object (string, number, `true`, array) no longer authenticates the request; it answers `401`.
- Refresh token store failures (`store`, `revoke`) no longer leak raw errors; they answer `503 Refresh token store is unavailable`, and the presented token is not consumed.
- JWKS requests had no practical timeout (library default 30 s). New option `jwt.jwksTimeoutMs` (default 5000, 100 to 30000).
- `@Resource` with an invalid `source` is denied; loader/resolver results that are not objects are denied (403).
- A custom strategy registration without `authenticate()` now stops startup.
- An unregistered strategy name in `@UseStrategy` is logged and answered `401`.

### Added

- `@Resource({ optional: true })`.
- Server-side redaction of JWTs, bearer values, private keys and credential-like key/value pairs in failure logs.
- Documentation set under `docs/` and `SECURITY.md`.
- Test suites: JWKS lifecycle, refresh-token lifecycle and concurrency, strategy registration and dependency injection, `UserResolver`, fail-closed authorization, resource resolution and error propagation, JWT claim hardening; clean-consumer verification (`test:consumer`) for npm and pnpm, and an ESM check (`test:consumer:esm`).
- Package metadata (`repository`, `homepage`, `bugs`).
