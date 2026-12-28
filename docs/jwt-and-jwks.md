# JWT and JWKS

## Verification rules

For every request the JWT strategy:

1. reads the token from `Authorization: Bearer <token>`;
2. verifies the signature with the key for the **configured** algorithm only. `alg: none` and algorithm-confusion tokens (for example an
   HS256 token signed with an RSA public key used as the HMAC secret) are refused;
3. checks `exp`, `nbf`, `iss` and `aud` (when configured) with `clockTolerance` seconds of skew;
4. requires a well-formed `exp` (a token without one, or with a non-numeric/past/far-future claim, is refused), a string `sub`, and refuses
   refresh tokens presented as access tokens;
5. builds the identity: all claims plus `id`, always taken from `sub` (a claim named `id` cannot override it), then runs your
   [`UserResolver`](./user-resolver.md) if one is configured.

Any failure answers `401` with a generic body. The cause is logged on the server only.

## Symmetric keys (HS256/384/512)

```ts
jwt: { algorithm: 'HS256', secret: process.env.JWT_SECRET, issuer: 'https://api.example.com', audience: 'example-api' }
```

The secret needs at least 32 characters. `generateSecret()` returns a 256-bit URL-safe secret.

## Asymmetric keys (RS, ES, PS)

Static public key (and a private key if this application also **issues** tokens):

```ts
jwt: {
  algorithm: 'RS256',
  publicKey: process.env.JWT_PUBLIC_KEY,
  privateKey: process.env.JWT_PRIVATE_KEY, // only to call NeioreAuthService.generateTokens
  issuer: 'https://api.example.com',
  audience: 'example-api',
}
```

## JWKS: verifying tokens from an identity provider

```ts
jwt: {
  algorithm: 'RS256',
  jwksUri: 'https://idp.example.com/.well-known/jwks.json',
  issuer: 'https://idp.example.com/',
  audience: 'example-api',
  jwksTimeoutMs: 5000, // optional
}
```

Rules enforced at startup: HTTPS (plain HTTP only for `localhost`, `127.0.0.1`, `::1`), no user/password in the URL, `issuer` and
`audience` both set (otherwise a token minted by the same key set for another service would be accepted), and an asymmetric algorithm.

### How keys are fetched, cached and rotated

- The key is selected by the token's `kid`. Keys are cached for **10 minutes** (up to 5 keys per client).
- A token whose `kid` is not cached triggers a fetch of the JWKS. That is how a rotated-in key is picked up without a restart.
- Discovery is **rate limited** to 10 fetches per minute, so a flood of tokens with random `kid` values cannot turn your application into
  a request amplifier against the identity provider.
- A key that was removed at the provider stays usable here until its cache entry ages out (at most 10 minutes). That is the rotation
  window; plan provider-side rotation with it in mind (publish the new key first, retire the old one after the window).
- Each JWKS request has a timeout (`jwksTimeoutMs`, default 5 s). When the endpoint hangs, the request fails with `401` after that delay.

### Failure behaviour (all fail closed)

| JWKS situation                                                   | Result |
| ---------------------------------------------------------------- | ------ |
| Connection refused, DNS failure, reset, timeout                  | `401`  |
| HTTP 4xx/5xx, invalid JSON, wrong structure, empty key set       | `401`  |
| Key without material, bad parameters, unsupported type (`oct`)   | `401`  |
| Unknown `kid`, or the published key does not match the signature | `401`  |

There is no fallback to another key source: an unavailable JWKS never authenticates a request, and a configured HMAC secret is never
tried for an asymmetric configuration. Response bodies never contain the JWKS URL, addresses or the underlying error. Once the endpoint is
healthy again, the next request succeeds (failures are not cached).

## Issuing tokens

`NeioreAuthService.generateTokens({ sub, ...claims })` signs an access token (and a refresh token when `jwt.refreshToken` is set). Registered
claims in your payload (`iat`, `exp`, `nbf`, `iss`, `aud`, `jti`, `token_use`, `fid`, `session_exp`) are ignored; they come from the configuration. Asymmetric algorithms
need `privateKey`. See [refresh-tokens.md](./refresh-tokens.md).
