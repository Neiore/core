---
title: Policies
sidebar_position: 6
---

A policy is your own decision logic.

```ts
@Injectable()
export class UnpublishedPolicy implements AuthorizationPolicy {
  evaluate({ user, request, resource }: AuthorizationContext) {
    return (resource as Article | null)?.published === false;
  }
}
```

```ts
@Resource({ source: 'params', property: 'id', loader: ArticleLoader })
@Policy(UnpublishedPolicy)
@Post(':id/publish')
publish() {}
```

- `evaluate` may be async.
- It must return exactly `true`. `1`, `'yes'` or an object deny.
- `@Policy(A, B)` requires both.
- A class is resolved through Nest and reused; an instance is used as is.
- A thrown `HttpException` keeps its status; other errors answer `500`.

Use policies for rules that equality conditions cannot express: time windows, state machines, quotas.
