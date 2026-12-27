---
title: Custom strategies
sidebar_position: 6
---

Anything you can verify (an API key, a signed header, a client certificate) plugs in as a Passport strategy.

## Three ways to register

| Form | Use when |
| --- | --- |
| `{ name, strategy: instance }` | You already have the object |
| `{ name, strategy: StrategyClass }` | It needs your services; register the class in `providers` |
| `{ name, factory: (ctx) => strategy }` | You want the configured `ctx.userResolver`; may be async |

Names must be unique. `jwt`, `session` and `local` are reserved. Every strategy needs an `authenticate()` method. Any problem stops startup.

## A complete example

An instance strategy:

<Sample file="strategies/api-key.strategy.ts" />

A class strategy with an injected service:

<Sample file="strategies/account-key.strategy.ts" />

Registration and use:

<Sample file="strategies/app.module.ts" />

:::tip Factory form
`{ name: 'api-key', factory: ({ userResolver }) => new ApiKeyStrategy(keys, userResolver) }` hands your strategy the shared resolver.
:::

## Selecting a strategy

Routes use `authentication.defaultStrategy` (`jwt` unless changed). `@UseStrategy('name')` overrides it on a route or controller.

## Rejecting a credential

Call `this.fail()`, return a falsy value from `validate`, or throw `UnauthorizedException`. Any **other** error is treated as a fault in your code and answers `500`.

## Using a Passport strategy package

`NeiorePassportStrategy(Strategy, 'name')` replaces `PassportStrategy` from `@nestjs/passport`:

```ts
import { NeiorePassportStrategy } from '@neiore/core/extension';
import { Strategy } from 'passport-custom'; // your own dependency

@Injectable()
export class HeaderStrategy extends NeiorePassportStrategy(Strategy, 'header') {
  async validate(req: { headers: Record<string, string> }) {
    return req.headers['x-token'] === 'demo' ? { id: 'token-user' } : null;
  }
}
```

The original `PassportStrategy` registers on the process-wide Passport object; the replacement keeps the strategy inside its own module.

## Security notes

- Compare and store **hashes** of API keys, not the keys.
- Rate limit credential checks.
