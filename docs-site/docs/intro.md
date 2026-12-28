---
title: Introduction
slug: /intro
---

**Neiore** (`@neiore/core`) is an authentication and authorization library for NestJS, built on [Passport](https://www.passportjs.org/) and [CASL](https://casl.js.org/). This documentation describes version **2.0.0**.

## What it does

- Verifies **JWT** bearer tokens and issues access and refresh tokens.
- Verifies keys published as a **JWKS**.
- Runs **your own Passport strategies** for any other credential.
- Turns a verified identity into **your user** through a `UserResolver`.
- Enforces **authorization**: roles, permissions, CASL abilities, declarative rules, policies and resource checks.

## What it does not do

Neiore is **database-agnostic**. It has no user store, no storage adapters, no controllers and no sessions. Your application decides who a caller is before tokens are issued, owns every record, and defines every route.

| Concern | Neiore | Your application |
| --- | --- | --- |
| Verify a token's signature, expiry, issuer, audience, algorithm | Does it | Supplies keys and expected values |
| Verify any other credential | Runs your strategy | Implements the strategy |
| Store and look up users | No | Does it |
| Persist refresh tokens | Defines the contract | Implements the store |
| Decide whether a user may act | Enforces | Defines the data and rules |

The full boundary is in [What Neiore Does Not Provide](./concepts/what-neiore-does-not-provide.md).

## Three principles

1. **Fail closed.** Anything that cannot be evaluated is denied. A route with no authorization rule answers `403`.
2. **Validate at startup.** Unknown options, weak secrets and unsafe combinations stop the application before it serves a request.
3. **Your code stays yours.** Resolvers, loaders, policies and stores are ordinary Nest providers.

## Where to start

- New to the library: [install it](./getting-started/installation.md), then follow the [quick start](./getting-started/quick-start.md).
- Want the mental model first: [how it works](./concepts/how-it-works.md).
- Going live: [production checklist](./advanced/production-checklist.md).
