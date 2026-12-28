---
title: JWT authentication
sidebar_label: JWT
sidebar_position: 2
---

`jwt` is the built-in strategy. It reads `Authorization: Bearer <token>`.

## Configuration

```ts
jwt: {
  secret: process.env.JWT_SECRET,       // HMAC: at least 32 characters
  algorithm: 'HS256',                   // default; also HS384, HS512
  issuer: 'https://api.example.com',    // checked and set on issued tokens
  audience: 'example-api',              // checked and set on issued tokens
  expiresIn: '15m',                     // access token lifetime
  clockTolerance: 5,                    // seconds of clock skew, max 300
}
```

For RSA, ECDSA and RSA-PSS see [asymmetric keys and JWKS](./asymmetric-keys-and-jwks.md).

## Verification rules

1. The signature is verified for the **configured** algorithm only. `alg: none` and algorithm-confusion tokens are refused.
2. `exp`, `nbf`, and `iss` / `aud` when configured, are checked.
3. A numeric `exp` is mandatory: a token without one is refused. An `iat` far in the future is refused.
4. `sub` must be a non-empty string.
5. A refresh token is refused as an access token.

Then the identity is built from all claims plus `id`, which always comes from `sub` (a claim named `id` cannot override it). Your [UserResolver](./user-resolver.md) runs next.

Every failure answers `401` with a generic body.

:::note
The optional `typ` header is not checked.
:::

## Issuing tokens

```ts
const { accessToken, refreshToken } = await this.auth.generateTokens({
  sub: user.id,
  roles: user.roles,
});
```

- `sub` is required.
- `iat`, `exp`, `nbf`, `iss`, `aud`, `jti`, `token_use`, `fid` and `session_exp` in your payload are ignored; the library sets what it needs.
- `refreshToken` is present only when `jwt.refreshToken` is configured.

:::caution Claims are readable
A JWT is signed, not encrypted. Do not put confidential data in it.
:::

## Separate access-token settings

`jwt.accessToken: { secret, expiresIn }` overrides the access-token secret and lifetime.
