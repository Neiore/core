# Architecture

## Layout

```
src/
├── auth/                 NeioreModule (forRoot / forRootAsync), NeioreAuthService (token issuing/refresh)
├── authentication/       Passport integration
│   ├── strategy.registrar.ts   registers all configured strategies at startup
│   ├── guards/                 NeioreAuthGuard, GlobalAuthGuard
│   └── strategies/             jwt (the only built-in strategy)
├── authorization/        CASL integration
│   ├── authorization.service.ts   rules, abilities, policies, resource loading
│   ├── guards/                    AuthorizationGuard, GlobalAuthorizationGuard
│   └── decorators/                Roles, Permissions, Authorize, CheckAbility, Policy, Resource, ...
├── common/               decorators (Public, CurrentUser, UseStrategy), errors, types, utils
└── config/               configuration types + startup validation
```

## Module wiring

`NeioreModule` is the only entry point. It is global by default (`isGlobal: false` turns that off) and:

1. validates the configuration (`validateConfig`) and provides it as `NEIORE_MODULE_CONFIG` (also **exported**, so the guards used from the application's own modules can inject it);
2. imports `AuthenticationModule` (registers the strategies through `StrategyRegistrar`) and `AuthorizationModule` (provides `AuthorizationService`), and re-exports both;
3. registers two `APP_GUARD`s, `GlobalAuthGuard` then `GlobalAuthorizationGuard`. They always exist and decide at **runtime** from the validated configuration, which is why `globalGuard` works the same with `forRoot` and `forRootAsync`.

```mermaid
graph TD
  A[AppModule] --> B["NeioreModule.forRoot / forRootAsync"]
  B --> C[validateConfig → NEIORE_MODULE_CONFIG]
  B --> D[AuthenticationModule → StrategyRegistrar]
  B --> E[AuthorizationModule → AuthorizationService]
  B --> F[APP_GUARD: GlobalAuthGuard, GlobalAuthorizationGuard]
```

## Strategy registration

`StrategyRegistrar.onModuleInit` builds every enabled strategy from the resolved configuration and calls `passport.use(name, strategy)`:

- `jwt`: the only built-in strategy, fixed name;
- `authentication.strategies`: your classes (resolved from your application container, so they can inject your services), instances, or `factory` functions that receive the shared `userResolver`.

The `userResolver` (a class resolved from your application container, or an instance) is handed to the JWT strategy and to `factory` registrations. Class/instance custom strategies do **not** receive it.

## Request flow

```mermaid
sequenceDiagram
  participant C as Client
  participant A as GlobalAuthGuard
  participant P as Passport strategy
  participant Z as GlobalAuthorizationGuard
  participant S as AuthorizationService
  C->>A: request
  A->>A: @Public()? (and no @UseStrategy) → skip
  A->>P: authenticate (default or @UseStrategy)
  P-->>A: user (after optional UserResolver) or 401
  A->>Z: request.user
  Z->>Z: collect metadata, deny if none (fail-closed)
  Z->>S: roles / permissions / @Authorize / @CheckAbility / @Policy
  S-->>Z: allow or 403
  Z->>C: controller runs
```

## Authorization model

- **Rule** = `{ role?, permission?, action?+subject?, condition? }`, all present criteria must hold; no criteria → deny.
- **Group** = own criteria AND `anyOf` AND `allOf`; empty groups deny.
- **Resource**: from `@Resource` (loader or resolver → entity; 404 when a required resource is missing, `optional: true` lets the rules decide). CASL subjects are tagged on a **copy** of the entity so loaded objects are never mutated.
- **Ability**: created by your `AbilityFactory` (class via DI, or instance; may be async), cached per request and user. Without a factory (or in `custom` mode) the ability denies everything.
- **Policies**: classes reused from the container when registered, otherwise instantiated with DI; they must return exactly `true`.

## Failure handling

Errors thrown by your components (policies, ability factories, resource loaders and resolvers, `UserResolver`, strategies) never grant access. An `HttpException` keeps its status and body. Any other error is logged on the server with credentials redacted and answered with a generic `500`.

## Extension points

Custom strategies (`authentication.strategies`), `UserResolver`, `AbilityFactory`, `AuthorizationPolicy`, `ResourceLoader` / `ResourceResolver`.

## Not included (by design)

Neiore is database-agnostic and does not own your users or the way identities are established. It has no session-based authentication, no bundled storage for users or refresh tokens (you supply a `RefreshTokenStore`), and no controllers of its own: your application decides routes and how identities are established.

## Extension entry point

`@neiore/core/extension` exposes the building blocks for custom strategies: `NeiorePassportStrategy`, `finalizeIdentity`, `claimList`, `asStrategyOptions` and the registration types.
