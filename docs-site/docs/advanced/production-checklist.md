---
title: Production checklist
sidebar_position: 9
---

## Enforced when `NODE_ENV=production`

The application refuses to start unless:

1. `jwt.issuer` and `jwt.audience` are set, or `allowMissingIssuerAudience: true` accepts the risk.
2. Secrets are not recognisable placeholders.
3. Refresh tokens have a store with `store`, `consume`, `revoke` and `revokeFamily`, or `allowStatelessRefresh: true` accepts replayable tokens.

## Check yourself

- [ ] Secrets come from a secret manager, one per environment.
- [ ] Access tokens live about 15 minutes.
- [ ] The refresh store is shared by all instances and `consume` is atomic.
- [ ] Expired refresh records are cleaned up.
- [ ] `authorization.defaultBehavior` is still `deny`.
- [ ] Every `@Public()` route is intentional.
- [ ] Ownership rules have a `@Resource`.
- [ ] Token routes are rate limited.
- [ ] HTTPS is enforced at the edge.
- [ ] Server errors and repeated `401`s are monitored.
- [ ] `app.enableShutdownHooks()` is called.
