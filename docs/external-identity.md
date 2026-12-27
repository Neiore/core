# Application-owned identity: responsibility boundaries

Neiore verifies and authorizes requests. Your application owns its users and how identities are established. This page states where
Neiore stops, including when a token or an assertion comes from a system outside your application (a token service, a gateway, a
company directory).

| Concern                                                                                                              | Neiore                                        | Your application                                                     |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------- |
| Verifying a JWT (signature, expiry, issuer, audience, algorithm), including keys published as a JWKS (`jwt.jwksUri`) | ✔                                                  | Supplies the key source, issuer and audience                         |
| Verifying any other credential (an API key, a signed header, a client certificate)                                   | Runs your custom Passport strategy                 | Implements the strategy with a library you trust                     |
| Turning the verified identity into _your_ user (`UserResolver`)                                                      | Calls your resolver after verifying a JWT | ✔ Implements it                                                      |
| Your user data and where it is stored                                                                                | Not provided; Neiore is database-agnostic          | ✔                                                                    |
| Linking an external subject to one of your users                                                                     | Not provided                                       | ✔ Decide the policy (an unverified e-mail is not proof of ownership) |
| Deciding what the user may do (roles, permissions, abilities, policies)                                              | ✔ Enforces                                         | ✔ Defines the data and rules                                         |

## What the identity looks like

A strategy produces an _identity_ (`{ id, provider, … }` or the verified JWT claims). `finalizeIdentity(identity, resolver)` (from
`@neiore/core/extension`) passes it to your `UserResolver` (the JWT strategy does this itself; a custom strategy has to call it); the object you return becomes `request.user` and what `@CurrentUser()` injects.
`identity.id` is the subject the strategy verified; your resolver maps it to your own user (and may return `null` to reject the request).

## Not part of Neiore

- Creating, changing or deleting users, and any other user directory.
- Sign-in flows, sessions and the endpoints that run them: your application decides its routes.
- Storage of any kind (users, refresh tokens): you implement `RefreshTokenStore` on your own storage.

The full list is in [what-neiore-does-not-provide.md](./what-neiore-does-not-provide.md).

## Where to look

- [user-resolver.md](./user-resolver.md), [custom-strategies.md](./custom-strategies.md), [jwt-and-jwks.md](./jwt-and-jwks.md).
- Runnable demonstrations are in the separate `neiore-examples` repository (`examples/04-user-resolver` and
  `examples/14-external-identity-resolution`). Their fictional assertions are not verification mechanisms; any security-sensitive
  integration needs its own review.
