# Errors, exceptions and HTTP responses

This page describes what a client observes today. It documents behaviour; it does not promise behaviour that is not listed.

## Application errors and framework errors

- **Framework responses** are produced by Neiore's guards: `401` for authentication problems, `403` (or `404`, see below) for authorization
  decisions. They use NestJS's own `UnauthorizedException`, `ForbiddenException` and `NotFoundException`.
- **Application errors** are anything thrown by _your_ code that Neiore calls: a `UserResolver`, a `ResourceLoader`, a `ResourceResolver`, an
  `AbilityFactory`, a policy, a custom strategy, a refresh-token store.
  - An `HttpException` you throw keeps its status and body (`throw new NotFoundException()` inside a loader answers `404`,
    `throw new ForbiddenException('Account suspended')` inside a `UserResolver` answers `403`).
  - Any other error is **logged on the server** (message and stack, with JWTs, bearer values, private keys and password/secret-like pairs
    redacted) and the client sees a generic `500 Internal Server Error` without the cause. It is never converted into a `403` or `401`
    (an outage is not an authorization decision) and it never grants access. There is no option to change that.

Catch the errors you expect inside your own loader/policy/resolver and throw the `HttpException` you want. Error handling that belongs to
the application never needs a Neiore option.

## Responses produced by the guards

| Situation                                                                          | Status | Message                                                         |
| ---------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------- |
| No token, malformed/expired/invalid token, wrong issuer/audience/algorithm         | `401`  | generic, never states which check failed                        |
| Valid token but `UserResolver` returned `null` or a non-object                     | `401`  | generic                                                         |
| `UserResolver`, policy, ability factory, loader or resolver threw a non-HTTP error | `500`  | generic (`Internal Server Error`), cause logged                 |
| Authenticated request reaches the authorization guard without a user               | `401`  | `Authentication required`                                       |
| Route without any authorization rule (default `deny`)                              | `403`  | `Access denied`                                                 |
| `@Roles()`: none of the roles held                                                 | `403`  | `Insufficient role permissions`                                 |
| `@Permissions()`: a required permission missing                                    | `403`  | `Insufficient permissions`                                      |
| `@Authorize()` evaluated to false                                                  | `403`  | `Authorization denied`                                          |
| `@CheckAbility()` denied                                                           | `403`  | `Insufficient permissions for this action`                      |
| `@Policy()` returned anything other than `true`                                    | `403`  | `Policy check failed`                                           |
| `AuthorizationService.assertCan()` denied                                          | `403`  | `Insufficient permissions` (`InsufficientPermissionsException`) |
| Refresh token invalid, expired or not a refresh token                              | `401`  | `Invalid or expired refresh token`                              |
| Refresh token already used or revoked (reuse)                                      | `401`  | `Refresh token has already been used or revoked`                |
| `refreshTokens` transform changed the subject                                      | `401`  | `Refresh-token transformation must preserve the subject`        |
| Refresh-token store failure                                                        | `503`  | `Refresh token store is unavailable`                            |

## Resource lookup (`@Resource`): behaviour per form

Loaders and resolvers follow the same contract.

| Registration form                                            | Entity found                                                                          | Nothing found (`null`/`undefined`)                                                                                    | Loader/resolver throws                                        | Source                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------- |
| `{ source, property, loader }`                               | The entity is checked by the route's rules (`@Authorize`, `@CheckAbility`, `@Policy`) | **`404`** `Resource not found`                                                                                        | `HttpException` keeps its status; other errors: generic `500` | `AuthorizationService.resolveResource` |
| `{ resolver }`                                               | Same                                                                                  | **`404`** `Resource not found`                                                                                        | Same                                                          | same                                   |
| Either form with `optional: true`                            | Same                                                                                  | no resource: **the rules decide** (a `condition` needs the entity and denies with `403`; a role rule can still allow) | Same                                                          | same                                   |
| `{ source, property }` without loader                        | `403` `Access denied` (logged) unless `allowUntrustedInput: true`                     | n/a                                                                                                                   | n/a                                                           | same                                   |
| `{ source: 'unknown…' }` without resolver                    | `403` `Access denied` (logged)                                                        | n/a                                                                                                                   | n/a                                                           | same                                   |
| Loader/resolver returns a non-object (string, number, array) | `403` `Access denied` (logged)                                                        | n/a                                                                                                                   | n/a                                                           | same                                   |

If the request value itself is missing (`value === undefined || null`), no loader is called; a required resource is then `404`, an optional one
is "no resource".

**Behaviour change in 2.0.0.** Earlier builds answered `404` only for loaders; a resolver that found nothing let the rules run with no resource.
Both now answer `404` unless the route says `optional: true`.

## Public exception classes

All are exported from `@neiore/core` and extend `HttpException`.

| Class                              | Default message            | Status | Thrown by Neiore itself?                       |
| ---------------------------------- | -------------------------- | ------ | ---------------------------------------------- |
| `AuthenticationRequiredException`  | `Authentication required`  | 401    | **No** (available for your code)               |
| `AuthenticationFailedException`    | `Authentication failed`    | 401    | **No**                                         |
| `InvalidTokenException`            | `Invalid or expired token` | 401    | **No**                                         |
| `AuthorizationDeniedException`     | `Authorization denied`     | 403    | **No**                                         |
| `InsufficientPermissionsException` | `Insufficient permissions` | 403    | **Yes**, by `AuthorizationService.assertCan()` |

Constructor of each: `new X(message?: string)`. Use them in your own services to produce responses consistent with Neiore's, for example
`throw new AuthorizationDeniedException('Not your document')`. The guards themselves use NestJS's built-in exceptions, so do not rely on
`catch (e) { if (e instanceof InvalidTokenException) … }` to detect an invalid token.

## Logging

- Misconfiguration found while handling a request (a `@Resource` without loader, a non-object resource) is
  logged at `error` level by the `AuthorizationService` logger with the class and handler names. No token, secret or user data is logged.
- At start-up the strategy registrar logs the registered strategy names; a missing ability factory logs a warning.
- Errors thrown by _your_ code are logged by Neiore's guards at `error` level with the message and stack **after redaction** of JWTs, bearer values, private keys and password/secret-like pairs. Redaction is pattern based: still keep secrets, connection strings and personal data out of exception messages.
- `NeioreAuthGuard` logs a failing strategy or resolver on the server as `Authentication error for strategy "<name>": <message>` (redacted) and answers a generic `500`; a rejected credential is a generic `401`.
- Neiore never sends store, resolver, loader or policy error details to the client.

## Troubleshooting unexpected server errors

| Symptom                              | Likely cause                                           | Action                                                                                      |
| ------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `500` on a route with `@Resource`    | The loader or resolver threw a non-HTTP error          | Read the server log; catch the expected failure in your loader and throw an `HttpException` |
| `500` on a route with `@Policy`      | `evaluate()` threw, or the class could not be resolved | Same; a policy class must be resolvable by Nest (provide it in a module)                    |
| `500` on every authorized route      | The ability factory throws                             | Test the factory on its own                                                                 |
| `503` on refresh/revocation          | Your `RefreshTokenStore` threw                         | Fix the store; the client may retry                                                         |
| `403 Access denied` instead of `404` | See the resource table above                           | Use a loader or resolver; a missing resource is `404`                                       |
