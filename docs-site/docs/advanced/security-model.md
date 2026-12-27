---
title: Security model
sidebar_position: 8
---

This describes technical controls. It is not a certification or a compliance claim, and the library has **not been independently audited**.

## Enforced by the library

- The JWT algorithm is pinned; `none` and confusion attacks are rejected.
- Access tokens need a valid `exp` and a string `sub`.
- A JWKS setup requires `issuer`, `audience` and HTTPS, and fails closed.
- Refresh tokens use a separate secret, have an absolute session end and, with a store, rotate once with reuse detection.
- Authorization denies whatever it cannot evaluate.
- Errors never grant access and are not sent to clients.

## Your responsibilities

- Verify credentials before issuing tokens.
- Keep secrets in a secret manager; rotate them.
- Serve over HTTPS.
- Rate limit the routes that issue and refresh tokens, for example with `@nestjs/throttler`.
- Protect tokens on the client.
- Make `consume` atomic and shared between instances.
- Load resources from your data for ownership checks.
- Treat server logs as sensitive.

## Threats and controls

| Threat | Control | Left to you |
| --- | --- | --- |
| Forged or altered token | Signature and pinned algorithm | Protect the keys |
| Stolen access token | Short lifetime | Transport and client storage |
| Stolen refresh token | Single use, family revocation | A correct store |
| Token meant for another service | `issuer`, `audience` | Set both |
| Missing rule on a new route | Denied by default | Keep the default |
| Editing someone else's record | Resource checks | Declare `@Resource` |

## Reporting a vulnerability

Do not open a public issue. Follow [SECURITY.md](https://github.com/bsachref/neiore/blob/main/SECURITY.md).

Background reading: [RFC 8725, JWT best current practices](https://datatracker.ietf.org/doc/html/rfc8725) and the [OWASP Top 10](https://owasp.org/www-project-top-ten/).
