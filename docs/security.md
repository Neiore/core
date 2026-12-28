# Security

What the library enforces, what it leaves to you, and how to configure it safely. This describes technical controls only; it is not a certification or compliance claim.

## Enforced by the library

### JWT

- The accepted algorithm is pinned to `jwt.algorithm`; `none` and algorithm-confusion tokens (for example HS256 signed with an RSA public key) are rejected (end-to-end tests).
- Signature, expiry, and `issuer` / `audience` (when configured) are verified. **With `jwksUri`, `issuer` and `audience` are mandatory** (otherwise a token minted by the same key set for another service would be accepted), and the URI must be HTTPS (plain HTTP only for loopback).
- HMAC secrets must be at least 32 characters with at least 5 distinct characters. `clockTolerance` is limited to 300 s.
- Asymmetric keys via `publicKey` or `jwksUri` (cached, rate-limited, supports rotation; unknown `kid` is rejected).
- JWKS requests time out after `jwt.jwksTimeoutMs` (default 5 s); a refused, slow, malformed or unreachable key endpoint, or an unknown `kid`, ends in a generic `401` and never falls back to another key source or to the HMAC secret.
- A token without a string `sub` is rejected; `id` always comes from `sub`.
- Role and permission claims are normalized: only strings and arrays of strings count, and a string is compared exactly (never as a substring).

### Refresh tokens

- Separate secret (strength-checked for every access-token algorithm; must differ from the access secret). Refresh tokens are always HS256.
- **Absolute session lifetime** (`refreshToken.absoluteExpiresIn`, default 30d): rotation never extends a session past it.
- With a `refreshTokenStore`: single-use rotation, explicit revocation, and **reuse detection**: presenting an already-used token revokes the freshly issued pair and, if the store implements `revokeFamily`, the whole family. A new pair is issued before the old token is consumed, so a failure while issuing never burns the caller's token.
- Without a store, refresh tokens are stateless and reusable until expiry. Production deployments should configure a shared store whose `consume` is atomic across instances (a single conditional delete or compare-and-set).
- Unless you pass `transform`, rotation copies claims (roles, permissions) from the old token. Reload them from your database in `transform` so privilege changes take effect.

### Authorization

- **Fail-closed**: routes without authorization metadata are denied, rules with no criteria deny, conditions without a resource deny, incomplete `action`/`subject` pairs deny, the default ability denies everything.
- Roles and permissions come from the authenticated user, never from request input.
- `@Resource({ source })` without a loader is denied unless `allowUntrustedInput: true`.
- A required `@Resource` that cannot be resolved is `404`; `optional: true` makes the rules decide without a resource and never bypasses them. The per-request ability cache is keyed by request **and user**.
- A `UserResolver` that returns `null` or a non-object ends in `401`. An error thrown by a `UserResolver`, policy, ability factory, loader or resolver never grants access: an `HttpException` keeps its status, any other error is logged (credentials redacted) and answered with a generic `500`. Invalid resource values (non-object) are denied with `403`. Refresh-store failures end in `503` without consuming the presented token.
- A custom strategy without `authenticate()` stops startup; strategies are removed on shutdown.
- Authentication problems are 401 with a generic message; the cause is logged server-side only.

### Configuration

Validated at startup: unknown options, weak secrets, missing keys, reserved/duplicate strategy names, insecure `jwksUri`.

## Your responsibilities

- Secrets from the environment or a secret manager; never commit them.
- Prefer asymmetric keys or a JWKS endpoint when several services verify tokens.
- Short access tokens (15 minutes); configure `refreshTokenStore` (with `revokeFamily`) for refresh tokens.
- Use a `loader` (or `resolver`) that fetches the real entity for any ownership check, and scope its query by the user it receives. Without one, `@Resource({ source })` now denies the request.
- Don't expose a raw identity `profile` to clients.
- HTTPS/HSTS at your edge.
- Rate limiting on the endpoints that issue or refresh tokens (for example `@nestjs/throttler`).
- Neiore registers its strategies on a Passport instance owned by each module, so several applications or modules can coexist in one process, and a stopped application removes its strategies. A custom strategy _class_ that extends `@nestjs/passport`'s `PassportStrategy` still registers itself on the global singleton when constructed; extend `NeiorePassportStrategy` instead to keep it isolated. Strategies an application registered itself with `passport.use` are not visible to `NeioreAuthGuard`; register them through `authentication.strategies`.
- Don't log tokens, secrets or profiles. Server logs of failed authentications and authorizations can contain text from your own resolvers and stores (for example a database error message); keep secrets out of error messages and treat logs as sensitive.

## Reporting a vulnerability

See [SECURITY.md](../SECURITY.md).

## References

[OWASP Top 10](https://owasp.org/www-project-top-ten/) · [RFC 8725 (JWT BCP)](https://datatracker.ietf.org/doc/html/rfc8725) · [CASL](https://casl.js.org/)
