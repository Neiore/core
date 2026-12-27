---
title: What Neiore Does Not Provide
---

Neiore is a reusable authentication and authorization foundation for NestJS. It is not a user-management platform. It verifies credentials,
connects a verified identity to your user, and enforces your authorization rules. Everything below stays with your application.

| Responsibility | What your application does | What Neiore contributes |
| --- | --- | --- |
| User registration | Creates and verifies accounts | Nothing |
| User persistence | Owns the database, schema and queries | Calls your `UserResolver`, loaders and policies |
| Password management | Hashes, stores, checks and changes passwords | Nothing |
| Login and logout endpoints | Defines the routes and decides who may receive tokens | `NeioreAuthService` issues, rotates and revokes tokens |
| Password recovery | Sends and validates reset flows | Nothing |
| Social login | Integrates the provider | Runs a Passport strategy that you supply |
| OAuth2 authorization server and OpenID Connect provider | Uses a dedicated server or service | Verifies JWTs, including against a JWKS endpoint |
| Database adapters | Implements `RefreshTokenStore` on its own storage | Defines the contract only |
| Multi-tenant identity management | Models tenants and scopes its own queries | Enforces the rules you write |

Neiore also has no controllers of its own, no server-side sessions and no administration interface.

Refresh tokens can be revoked through your store. Access tokens cannot: they are verified without a store lookup and remain valid until they
expire.
