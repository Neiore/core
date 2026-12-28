---
title: FAQ
sidebar_position: 2
---

### Does Neiore need a database?
No. It never reads or writes yours. You provide a `RefreshTokenStore` only if you want single-use refresh tokens.

### Does it provide routes that issue tokens?
No. You write them, so the credential check is yours.

### Can I verify tokens issued by another system?
Yes, with its public key or [JWKS](../authentication/asymmetric-keys-and-jwks.md), plus `issuer` and `audience`.

### Can I use authentication without authorization?
Yes. Leave `authorization` out. Authorization relies on an authenticated `request.user`.

### Can I use roles without CASL rules?
Yes. Use `@Roles` or `@Permissions` with no ability factory, or set `mode: 'custom'`. `@casl/ability` remains a peer dependency.

### Can I combine two credentials on one route?
`@UseStrategy('jwt', 'api-key')` accepts **either**. It does not require both.

### Does it support sessions or cookies?
No sessions. The JWT strategy reads the bearer header only; to read a token elsewhere, write a [custom strategy](../authentication/custom-strategies.md).

### Is it ESM or CommonJS?
CommonJS. ES-module applications can `import` it.

### Has it been audited?
Not by an independent party.
