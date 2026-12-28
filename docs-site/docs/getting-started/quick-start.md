---
title: Quick start
sidebar_position: 2
---

In a few minutes you will have an application that issues tokens, protects every route and enforces a role. All code on this page is compiled and tested against the library.

## 1. Register the module

<Sample file="quickstart/app.module.ts" />

Two switches matter here:

- `authentication.globalGuard` requires a valid token on **every** route except `@Public()` ones.
- `authorization.globalGuard` requires every route to **declare a rule**.

## 2. Issue tokens

Neiore does not decide who a caller is. Your code does, then asks `NeioreAuthService` for tokens.

<Sample file="quickstart/tokens.controller.ts" />

:::danger Replace the demo check
`clientKey === 'demo-key'` stands in for your real verification. Never ship it.
:::

## 3. Protect routes

<Sample file="quickstart/reports.controller.ts" />

## 4. Start the application

<Sample file="quickstart/main.ts" />

```bash
export JWT_SECRET=$(node -e "console.log(require('@neiore/core').generateSecret())")
npm run start
```

## 5. Call it

```bash
TOKEN=$(curl -s -X POST localhost:3000/auth/tokens \
  -H 'content-type: application/json' -d '{"clientKey":"demo-key"}' | jq -r .accessToken)

curl -i localhost:3000/reports/status                                    # 200, public
curl -i localhost:3000/reports                                           # 401, no token
curl -i localhost:3000/reports -H "authorization: Bearer $TOKEN"         # 200, has the admin role
curl -i localhost:3000/reports/forgotten -H "authorization: Bearer $TOKEN" # 403, no rule declared
```

The last request surprises people: the route has no rule, so it is **denied**. Add `@AllowAuthenticated()`, `@Roles()` or another rule. See [authorization overview](../authorization/overview.md).

## Next steps

| You want to | Read |
| --- | --- |
| Return your own user from a token | [UserResolver](../authentication/user-resolver.md) |
| Keep sessions alive | [Refresh tokens](../authentication/refresh-tokens.md) |
| Check ownership | [Resources](../authorization/resources.md) |
| Load secrets from a config service | [Async configuration](../advanced/async-configuration.md) |
