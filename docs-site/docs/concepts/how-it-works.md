---
title: How it works
sidebar_position: 1
---

## Module wiring

`NeioreModule` is the single entry point. It validates your configuration, registers the strategies and adds two application-wide guards. Both guards always exist and decide at runtime whether to act, which is why `globalGuard` also works with `forRootAsync`.

```mermaid
graph TD
  A[Your AppModule] --> B["NeioreModule.forRoot / forRootAsync"]
  B --> C[Validate configuration]
  B --> D[Register Passport strategies]
  B --> E[AuthorizationService]
  B --> F[Authentication guard, then authorization guard]
```

## A request, step by step

```mermaid
flowchart TD
  R([Request]) --> P{"Public and no UseStrategy?"}
  P -- yes --> H([Handler runs])
  P -- no --> A[Run the Passport strategy]
  A -- rejected --> U([401])
  A -- identity --> UR[UserResolver, if configured]
  UR -- null --> U
  UR -- user --> Z{Authorization enabled?}
  Z -- no --> H
  Z -- yes --> M{"Rule declared or AllowAuthenticated?"}
  M -- no --> F([403])
  M -- rules --> RP[Roles, permissions]
  RP --> RS["Load resource (rules, abilities, policies)"]
  RS -- missing --> NF([404])
  RS --> EV["Authorize, CheckAbility, Policy"]
  EV -- denied --> F
  EV -- allowed --> H
```

This diagram shows the global-guard setup. A `@Public()` route also skips authorization. With `@AllowAuthenticated()` and no rule, the request goes straight to the handler. Roles and permissions are checked **before** the resource is loaded, so a user without the role gets `403` even if the resource does not exist.

## Vocabulary

| Term | Meaning |
| --- | --- |
| Strategy | A Passport strategy that checks a credential |
| Identity | What a strategy produces: the verified claims, or your strategy's object |
| User | What your `UserResolver` returns; it becomes `request.user` |
| Ability | A CASL object describing what a user can do |
| Resource | The entity a rule is evaluated against |

## Where errors go

An `HttpException` thrown by your code keeps its status. Any other error becomes a generic `500`, logged on the server with credentials redacted. Neither ever grants access. See [error handling](../advanced/error-handling.md).
