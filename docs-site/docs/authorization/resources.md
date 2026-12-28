---
title: Resources
sidebar_position: 5
---

Rules such as "only the author may update" need the entity. `@Resource` tells the guard where to get it, so that decisions use **your data**, not what the client sent.

## Loader or resolver

```ts
@Resource({ source: 'params', property: 'id', loader: ArticleLoader }) // from one request value
@Resource({ resolver: DraftResolver })                                 // full control
```

`source` is `params`, `body` or `query`. A loader also receives `load.user`, so you can restrict the query to what that user may see.

## Full example

<Sample file="authorization/articles.ts" />

<Sample file="authorization/articles.controller.ts" />

<Sample file="authorization/app.module.ts" />

## Missing resources

| Situation | Result |
| --- | --- |
| Loader or resolver returns `null` / `undefined` | `404 Resource not found` |
| The request value is absent | `404` |
| Same, with `optional: true` | No resource; the rules decide. A `condition` then denies |
| Returns a string, number or array | `403` |
| `source` with no loader | `403`, unless `allowUntrustedInput: true` |
| Throws `HttpException` | That status |
| Throws anything else | `500` |

:::danger `allowUntrustedInput`
It hands raw client input to your rule. Use it only when the rule validates that input itself and never treats it as proof of ownership.
:::

## When the resource is loaded

Only when the route has `@Authorize`, `@CheckAbility` or `@Policy`. A route with just `@Roles` or `@Permissions` never calls the loader, so it cannot produce a `404`.

Your handler receives the request parameters, not the loaded entity; load it again or cache it in your own service if you need it.
