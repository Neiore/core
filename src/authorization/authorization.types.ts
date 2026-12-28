import { ExecutionContext, Type } from '@nestjs/common';
import type { AnyAbility } from '@casl/ability';
import { AuthorizationContext, AuthRequest } from '../common/types/auth.types';

/** Extra information handed to the ability factory. */
export interface AbilityContext {
  request?: AuthRequest;
}

/**
 * Ability factory interface.
 * Applications implement this to create CASL abilities for users. It can be a class (resolved with
 * dependency injection, so it may inject services) or an instance, and may be async.
 */
export interface AbilityFactory<TUser = any> {
  createForUser(user: TUser, context?: AbilityContext): AnyAbility | Promise<AnyAbility>;
}

/**
 * Authorization policy interface (used with @Policy()).
 */
export interface AuthorizationPolicy<TUser = any, TResource = any> {
  evaluate(context: AuthorizationContext<TUser, TResource>): boolean | Promise<boolean>;
}

/** A policy class (resolved with DI) or instance. */
export type PolicyRef = Type<AuthorizationPolicy> | AuthorizationPolicy;

/** Context handed to loaders and resolvers. */
export interface ResourceLoadContext {
  /** The authenticated user. A loader may use it to scope its query. */
  user: unknown;
}

/**
 * Full custom resource resolver (used with @Resource({ resolver })).
 *
 * Same contract as a loader: returning null/undefined means the resource does not exist, which is
 * a 404 for a required resource (the default) and "no resource" when the decorator is `optional`.
 */
export interface ResourceResolver {
  resolve(context: ExecutionContext, load?: ResourceLoadContext): Promise<unknown> | unknown;
}

/**
 * Loads the entity identified by a request value (used with @Resource({ loader })).
 * Return null/undefined when the entity does not exist: a required resource then fails with 404.
 */
export interface ResourceLoader {
  load(
    id: unknown,
    context: ExecutionContext,
    load?: ResourceLoadContext,
  ): Promise<unknown> | unknown;
}
