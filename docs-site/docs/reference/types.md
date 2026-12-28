---
title: Types and interfaces
sidebar_position: 4
---

## Interfaces you implement

```ts
interface UserResolver<TIdentity = AuthenticatedUser, TUser = AuthenticatedUser> {
  resolve(identity: TIdentity): Promise<TUser | null | undefined> | TUser | null | undefined;
}
interface AbilityFactory<TUser = any> {
  createForUser(user: TUser, context?: AbilityContext): AnyAbility | Promise<AnyAbility>;
}
interface AuthorizationPolicy<TUser = any, TResource = any> {
  evaluate(context: AuthorizationContext<TUser, TResource>): boolean | Promise<boolean>;
}
interface ResourceLoader {
  load(id: unknown, context: ExecutionContext, load?: ResourceLoadContext): Promise<unknown> | unknown;
}
interface ResourceResolver {
  resolve(context: ExecutionContext, load?: ResourceLoadContext): Promise<unknown> | unknown;
}
```

`RefreshTokenStore` is described under [refresh tokens](../authentication/refresh-tokens.md#the-store-contract).

## Other exported types

| Type | Purpose |
| --- | --- |
| `NeioreModuleConfig`, `AuthenticationConfig`, `AuthorizationConfig`, `JwtConfig`, `JwtTokenConfig`, `JwtAlgorithm` | Configuration |
| `NeioreModuleOptions`, `NeioreModuleAsyncOptions` | Module options |
| `AuthenticatedUser`, `JwtPayload`, `TokenPair` | Identity and tokens |
| `AuthRequest` | Minimal request shape |
| `AuthorizationContext`, `AbilityContext`, `ResourceLoadContext` | Passed to your code |
| `AuthorizationRule`, `AuthorizationOptions`, `AuthorizationCondition`, `AbilityRequirement`, `ResourceOptions`, `PolicyRef` | Decorator options |
| `AuthorizationMode`, `DefaultBehavior`, `NeioreAuthStrategy` | Enumerations |
| `CustomStrategyRegistration`, `StrategyFactoryContext`, `PassportStrategyLike`, `StrategyMetadata`, `AuthenticationContext` | Strategies |
