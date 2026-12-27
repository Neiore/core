---
title: Authentication overview
sidebar_label: Overview
sidebar_position: 1
---

Authentication answers **who is calling**.

| Piece | Role |
| --- | --- |
| `NeioreAuthGuard` | Runs the selected strategy and sets `request.user` |
| `@Public()` | The route needs no token |
| `@UseStrategy('a', 'b')` | Choose one or several strategies; first success wins |
| `@CurrentUser()` | Read `request.user`, or one property: `@CurrentUser('id')` |
| `NeioreAuthService` | Issue, refresh and revoke tokens |
| `UserResolver` | Turn an identity into your user |

## Global protection

```ts
NeioreModule.forRoot({
  authentication: { globalGuard: true, jwt: { secret } },
});
```

Every route now requires authentication. Opt out per route or controller with `@Public()`.

## Per-route protection

Leave the global guards off and add them where you need them. This example also shows a route that is public for global guards but still runs a strategy, to exchange an API key for tokens. The strategy class is shown under [custom strategies](./custom-strategies.md).

<Sample file="per-route/app.module.ts" />

Authorization rules are **not** evaluated on `@Public()` routes.

## Results

| Situation | Status |
| --- | --- |
| Missing, invalid or expired credential | `401` |
| `UserResolver` returned `null` | `401` |
| `@UseStrategy` names a strategy that is not registered | `401` |
| Your resolver or strategy threw a non-HTTP error | `500` |
