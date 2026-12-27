---
title: Organising your project
sidebar_position: 3
---

Neiore imposes no folder layout. This one keeps each responsibility in one place as an application grows.

```text
src/
├── app.module.ts            NeioreModule.forRoot / forRootAsync
├── identity/
│   ├── token.controller.ts  your routes that issue, refresh and revoke tokens
│   ├── app-user.resolver.ts UserResolver
│   └── refresh-store.ts     RefreshTokenStore
├── authorization/
│   ├── abilities.ts         AbilityFactory
│   └── policies/            AuthorizationPolicy classes
└── articles/
    ├── articles.controller.ts
    └── article.loader.ts    ResourceLoader next to the feature it serves
```

## Register your classes as providers

Every class you hand to Neiore (resolver, store, strategy, ability factory, loader, resolver, policy) should also be listed in the `providers` of one of your modules. Nest then builds it with its real dependencies. See [dependency injection](../advanced/dependency-injection.md).

## Keep configuration in one place

Configure the module once, in the root module. It is global by default, so feature modules can inject `NeioreAuthService` and `AuthorizationService` without importing anything.
