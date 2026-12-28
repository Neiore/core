---
title: Error handling
sidebar_position: 5
---

## One contract for your code

Applies to resolvers, loaders, policies, ability factories and strategies.

| Your code throws | Client receives | Logged |
| --- | --- | --- |
| `HttpException` | Its status and body | No extra handling |
| Anything else | Generic `500` | Message and stack, redacted |

An outage is never disguised as `401` or `403`, and never grants access. Refresh-store failures are the exception to `500`: they answer `503`.

```ts
async load(id: string) {
  try {
    return await this.repository.find(id);
  } catch (error) {
    if (isTimeout(error)) throw new ServiceUnavailableException();
    throw error; // becomes a logged 500
  }
}
```

## Redaction

Before logging, JWTs, bearer and basic values, PEM keys and pairs that look like passwords or secrets are replaced. Redaction is pattern based, so still keep secrets and personal data out of error messages.

## Exception classes

See [HTTP responses](../reference/http-responses.md#exception-classes).
