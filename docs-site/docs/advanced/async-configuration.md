---
title: Async configuration
sidebar_position: 1
---

Use `forRootAsync` when values come from an injected service or a secret manager.

<Sample file="async/app.module.ts" />

- `imports` makes providers visible to the factory; `inject` lists what it receives.
- The factory may be `async`. Its result is validated exactly like `forRoot`.
- `globalGuard` works the same way.
- `isGlobal` sits beside `useFactory`, not inside the returned configuration.

With `@nestjs/config`, use `imports: [ConfigModule]`, `inject: [ConfigService]` and `config.getOrThrow('JWT_SECRET')`.
