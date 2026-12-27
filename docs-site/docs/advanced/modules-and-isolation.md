---
title: Modules, lifecycle and isolation
sidebar_position: 4
---

## Global by default

`NeioreModule` is global. To limit its exports to the modules that import it, pass `{ isGlobal: false }`:

```ts
NeioreModule.forRoot(config, { isGlobal: false });
NeioreModule.forRootAsync({ useFactory, isGlobal: false });
```

The application-wide guards are registered either way.

## Strategy isolation

Strategies live on a Passport instance owned by the module, not on the process-wide one. Several applications in a single process, such as parallel tests, do not overwrite each other.

## Lifecycle

Strategies are registered at initialisation and removed on shutdown. Call `app.enableShutdownHooks()` so that shutdown runs on process signals.

A strategy you register yourself with `passport.use` is invisible to `NeioreAuthGuard`; use `authentication.strategies`.
