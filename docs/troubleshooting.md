# Troubleshooting

## The application does not start

| Startup error (wording paraphrased; the real message names the exact option)       | Cause and fix                                                                                                         |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Unknown option in the configuration                                                | A misspelt or removed option. Check [configuration.md](./configuration.md).                                           |
| `jwt.secret must be at least 32 characters` / placeholder secret rejected          | Use `generateSecret()` and a secret store.                                                                            |
| `jwt.issuer and jwt.audience are required in production`                           | Set both, or `allowMissingIssuerAudience: true` knowingly.                                                            |
| `refreshTokenStore must implement ... revokeFamily`                                | See [refresh-tokens.md](./refresh-tokens.md).                                                                         |
| `authentication.userResolver must be a class or an object with a resolve() method` | Pass a class or an object with `resolve()`.                                                                           |
| `Nest can't resolve dependencies of <YourResolver>`                                | Register the resolver (and what it injects) as a provider of your module, see [user-resolver.md](./user-resolver.md). |
| `"x" is a reserved strategy name` / duplicate name                                 | Strategy names must be unique; `jwt`, `session`, `local` are reserved.                                                |
| Strategy has no `authenticate()`                                                   | The registered object is not a Passport strategy.                                                                     |
| `ERR_REQUIRE_ESM` / types not found with Nest 12                                   | Node ≥ 22.12 and TypeScript ≥ 6 with `moduleResolution: bundler`; see [node-support.md](./node-support.md).           |

## A request is rejected

| Status                    | Meaning                                                                                                                                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `401 Unauthorized`        | No token, an invalid, expired or wrongly signed token, wrong issuer/audience/algorithm, an unreachable JWKS endpoint, an unknown `kid`, or the `UserResolver` rejected/failed. The body is intentionally generic. Turn on server-side logging to see the reason. |
| `403 Access denied`       | The route has no authorization rule (fail-closed; add `@AllowAuthenticated()`, `@Roles()`, ...), the user lacks the role/permission, or an explicit rule or policy denied it. A failing ability factory, policy, loader or resolver is a `500`, not a `403`.     |
| `404 Not Found`           | A required `@Resource` was not found (loader or resolver returned nothing, or the request value is missing). Use `optional: true` if the resource may be absent.                                                                                                 |
| `503 Service Unavailable` | The refresh-token store failed; nothing was issued or revoked. Retry.                                                                                                                                                                                            |

## Common situations

- **"All my routes answer 403 after enabling authorization."** With `globalGuard: true` each route needs a rule; see
  [authorization.md](./authorization.md).
- **"JWKS keys rotated and users get 401."** Signing keys are cached for 10 minutes; a token with an unknown `kid` triggers a refetch
  (rate-limited to 10 per minute). Publish the new key before signing with it. See [jwt-and-jwks.md](./jwt-and-jwks.md).
- **"JWKS endpoint is slow."** Requests are cut after `jwt.jwksTimeoutMs` (default 5000 ms) and answer 401 rather than hanging.
- **"My custom strategy is ignored."** Add `@UseStrategy('name')` on the route or set `authentication.defaultStrategy`.
- **"Two apps in tests overwrite each other's strategies."** Use `NeiorePassportStrategy` instead of `@nestjs/passport`'s `PassportStrategy`
  ([custom-strategies.md](./custom-strategies.md)).
- **"Duplicate Nest copies / `Cannot read properties of undefined`."** More than one copy of `@nestjs/common` or `passport` in
  `node_modules`. Neiore declares them as peers; make sure your package manager did not install a second copy (`npm ls @nestjs/common`).

## Logs

Failures are logged on the server with their cause. Responses never contain stack traces, hostnames or internal messages, but logs can
contain text from your own resolvers and stores (for example a database error). Treat logs as sensitive and do not put secrets into error
messages.

## By area

Each entry: **symptom → likely cause → supported resolution**, with the page that documents it.

### Installation

- **`@neiore/core` not found / E404** → the package is not on your registry → install a local archive (`npm install ./neiore-core-2.0.0.tgz`). See [getting-started.md](./getting-started.md).
- **Peer dependency warnings** → a peer is outside its declared range → align `@nestjs/*`, `passport`, `@casl/ability`, `rxjs`, `reflect-metadata` with [node-support.md](./node-support.md).
- **`EBADENGINE`** → Node below 22 → use Node 22 or later.
- **Types not found / `ERR_REQUIRE_ESM` with Nest 12** → TypeScript 5.x or Node below 22.12 → [node-support.md](./node-support.md).

### Configuration

- **`Configuration validation failed: …` thrown at import time** → `forRoot()` validates immediately → fix the named option; see [configuration lifecycle](./configuration.md#configuration-lifecycle).
- **A default seems ignored** → it is applied where used, not recorded by validation → see the defaults table in the same section.

### NestJS integration

- **Strategy cannot inject my provider** → register the strategy class in the `providers` of one of your modules so Nest builds it from your container ([custom-strategies.md](./custom-strategies.md)); the startup error names the strategy and the fix.
- **`Nest can't resolve dependencies of <YourResolver>`** → resolver not provided → [user-resolver.md](./user-resolver.md).

### Authorization usage

- **`403 Access denied` on a new route** → no rule declared → [authorization.md](./authorization.md#why-a-route-is-denied).
- **`404` where `403` was expected, or the reverse** → [errors-and-responses.md](./errors-and-responses.md#resource-lookup-resource-behaviour-per-form).
- **`500` from a loader, policy or ability factory** → your code threw a non-HTTP error → [errors-and-responses.md](./errors-and-responses.md).
- **Refresh and revocation behaviour** → [refresh-tokens.md](./refresh-tokens.md#troubleshooting-refresh-tokens).

### TypeScript

- **`Index signature for type 'string' is missing in type 'MyUser'`** → your user is an `interface` → use a `type` alias or extend `AuthenticatedUser` ([typescript.md](./typescript.md)).
