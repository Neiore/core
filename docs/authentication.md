# Authentication

Authentication answers **who is calling**. Neiore provides the JWT strategy and the hooks to add your own.

## Pieces

| Piece                                   | Role                                                                              |
| --------------------------------------- | --------------------------------------------------------------------------------- |
| `NeioreAuthGuard`                       | Runs the selected Passport strategy and attaches `request.user`; `401` on failure |
| `@Public()`                             | The route needs no token                                                          |
| `@UseStrategy('a', 'b')`                | Choose the strategy (or several: first success wins) for a route or controller    |
| `@CurrentUser()` / `@CurrentUser('id')` | Read `request.user` (or one property of it) in a handler                          |
| `NeioreAuthService`                     | Issue, refresh and revoke tokens                                                  |
| `UserResolver`                          | Map the verified identity to your own user ([guide](./user-resolver.md))          |
| `authentication.strategies`             | Register your own Passport strategies ([guide](./custom-strategies.md))           |

## Global or per-route guards

```ts
// every route protected; opt out with @Public()
NeioreModule.forRoot({ authentication: { globalGuard: true, jwt: {/* ... */} } });
```

```ts
// or only where you ask for it
@UseGuards(NeioreAuthGuard)
@Get('profile') profile() { /* ... */ }
```

Both global guards are always registered and read the configuration at runtime, so `globalGuard` behaves the same with `forRoot` and
`forRootAsync`. The authentication guard runs before the authorization guard.

A **token-issuing endpoint** that must run its own strategy but is exempt from the global guard combines `@Public()`, `@UseStrategy('name')` and
`@UseGuards(NeioreAuthGuard)`.

## Strategy isolation

Strategies live on a Passport instance owned by the Neiore module of the application, not on the process-wide Passport singleton. Two
applications in one process (tests, several servers) therefore never overwrite each other's strategies, and the module's strategies are
removed when the application shuts down.

## Errors

| Situation | Status |
| --- | --- |
| No credentials, bad credentials, expired token, or the `UserResolver` rejected the identity | `401` |
| `@UseStrategy()` names a strategy that is not registered (logged on the server) | `401` |
| Your strategy or `UserResolver` threw an error that is not an `HttpException` | `500` |
| Your strategy or `UserResolver` threw an `HttpException` | that status |
| Refresh store unavailable while issuing, rotating or revoking | `503` |
| Invalid configuration | the application does not start |

Exceptions you can import: `AuthenticationRequiredException`, `AuthenticationFailedException`, `InvalidTokenException`,
`AuthorizationDeniedException`, `InsufficientPermissionsException`.
