---
title: HTTP responses and exceptions
sidebar_position: 5
---

| Situation | Status | Message |
| --- | --- | --- |
| Invalid or missing credential | 401 | generic |
| Authorization guard reached without a user | 401 | `Authentication required` |
| Route without a rule | 403 | `Access denied` |
| `@Roles` not met | 403 | `Insufficient role permissions` |
| `@Permissions` not met | 403 | `Insufficient permissions` |
| `@Authorize` false | 403 | `Authorization denied` |
| `@CheckAbility` false | 403 | `Insufficient permissions for this action` |
| `@Policy` not `true` | 403 | `Policy check failed` |
| Required resource missing | 404 | `Resource not found` |
| Unexpected error in your code | 500 | `Internal Server Error` |
| Invalid or expired refresh token | 401 | `Invalid or expired refresh token` |
| Refresh token reused or revoked | 401 | `Refresh token has already been used or revoked` |
| `transform` changed the subject | 401 | `Refresh-token transformation must preserve the subject` |
| Refresh store failure | 503 | `Refresh token store is unavailable` |

## Exception classes

Each extends `HttpException` and takes an optional message.

| Class | Status | Thrown by the library |
| --- | --- | --- |
| `AuthenticationRequiredException` | 401 | No |
| `AuthenticationFailedException` | 401 | No |
| `InvalidTokenException` | 401 | No |
| `AuthorizationDeniedException` | 403 | No |
| `InsufficientPermissionsException` | 403 | By `assertCan` |

Use them in your own code. Do not rely on `instanceof InvalidTokenException` to detect a bad token: the guards use Nest's standard exceptions.
