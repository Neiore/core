import {
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Type,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { AnyAbility, createMongoAbility, subject as caslSubject } from '@casl/ability';
import { NEIORE_MODULE_CONFIG } from '../common/constants';
import { ValidatedNeioreModuleConfig } from '../config/configuration';
import {
  AuthorizationContext,
  AuthorizationMode,
  AuthorizationOptions,
  AuthorizationRule,
  ClassType,
} from '../common/types/auth.types';
import { claimList } from '../common/utils/claims.util';
import { getPath, looseEquals } from '../common/utils/object.util';
import { resolveInstance } from '../common/utils/di.util';
import {
  AbilityContext,
  AbilityFactory,
  AuthorizationPolicy,
  PolicyRef,
  ResourceLoader,
  ResourceLoadContext,
  ResourceResolver,
} from './authorization.types';
import { ResourceOptions } from './decorators/resource';
import { InsufficientPermissionsException } from '../common/errors/auth.errors';

type SubjectType = string | ClassType;

/**
 * AuthorizationService - centralized authorization logic (roles, permissions, CASL, policies,
 * conditions). Everything fails closed: incomplete rules and missing data deny access.
 */
@Injectable()
export class AuthorizationService implements OnModuleInit {
  private readonly logger = new Logger(AuthorizationService.name);
  private abilityFactory?: AbilityFactory;
  private readonly instances = new Map<unknown, unknown>();
  // request -> user object -> ability. The user is part of the key so an ability built for one user
  // is never returned for another user within the same request.
  private readonly abilityCache = new WeakMap<object, WeakMap<object, Promise<AnyAbility>>>();

  constructor(
    @Inject(NEIORE_MODULE_CONFIG) private readonly config: ValidatedNeioreModuleConfig,
    private readonly moduleRef: ModuleRef,
  ) {}

  async onModuleInit(): Promise<void> {
    const authz = this.config.authorization;
    if (authz.abilityFactory) {
      this.abilityFactory = await resolveInstance<AbilityFactory>(
        this.moduleRef,
        authz.abilityFactory,
        'authorization.abilityFactory',
      );
    } else if (authz.enabled && authz.mode === AuthorizationMode.CASL) {
      this.logger.warn(
        'No abilityFactory configured: CASL checks (action/subject, @CheckAbility) will always deny.',
      );
    }
  }

  /**
   * Build the CASL ability of a user. When a request is given the ability is cached for the
   * duration of that request.
   */
  async createAbility(user: unknown, context: AbilityContext = {}): Promise<AnyAbility> {
    const { request } = context;
    if (request && typeof request === 'object' && user !== null && typeof user === 'object') {
      let perUser = this.abilityCache.get(request);
      if (!perUser) this.abilityCache.set(request, (perUser = new WeakMap()));
      let pending = perUser.get(user);
      if (!pending) perUser.set(user, (pending = this.buildAbility(user, context)));
      return pending;
    }
    return this.buildAbility(user, context);
  }

  private async buildAbility(user: unknown, context: AbilityContext): Promise<AnyAbility> {
    if (this.config.authorization.mode === AuthorizationMode.CASL && this.abilityFactory) {
      return this.abilityFactory.createForUser(user, context);
    }
    // Default ability: deny everything.
    return createMongoAbility([]);
  }

  /** Check whether the user can perform `action` on `subject` (a type name, class, or entity). */
  async can(
    user: unknown,
    action: string,
    subject: unknown,
    context: AbilityContext = {},
  ): Promise<boolean> {
    const ability = await this.createAbility(user, context);
    return ability.can(action, subject);
  }

  /** Throws a 403 when the user cannot perform the action. */
  async assertCan(
    user: unknown,
    action: string,
    subject: unknown,
    context: AbilityContext = {},
  ): Promise<void> {
    if (!(await this.can(user, action, subject, context))) {
      throw new InsufficientPermissionsException();
    }
  }

  /**
   * Evaluate the options of @Authorize(). Own criteria, `anyOf` and `allOf` are combined with AND.
   * Options without any criterion deny.
   */
  async evaluateRules(
    user: unknown,
    options: AuthorizationOptions,
    context: AuthorizationContext,
  ): Promise<boolean> {
    const { anyOf, allOf, ...own } = options;
    let evaluated = false;

    if (Object.keys(own).length > 0) {
      evaluated = true;
      if (!(await this.evaluateRule(user, own, context))) return false;
    }
    if (anyOf !== undefined) {
      evaluated = true;
      let any = false;
      for (const rule of anyOf) {
        if (await this.evaluateRule(user, rule, context)) {
          any = true;
          break;
        }
      }
      if (!any) return false;
    }
    if (allOf !== undefined) {
      evaluated = true;
      if (allOf.length === 0) return false;
      for (const rule of allOf) {
        if (!(await this.evaluateRule(user, rule, context))) return false;
      }
    }
    return evaluated;
  }

  /** Evaluate a single rule: every criterion present must pass; a rule without criteria denies. */
  async evaluateRule(
    user: unknown,
    rule: AuthorizationRule,
    context: AuthorizationContext,
  ): Promise<boolean> {
    const criteria = ['role', 'permission', 'action', 'subject', 'condition'].filter(
      (key) => (rule as Record<string, unknown>)[key] !== undefined,
    );
    if (criteria.length === 0) return false;

    const u = (user ?? {}) as { roles?: unknown; permissions?: unknown };

    if (rule.role !== undefined && !claimList(u.roles).includes(rule.role)) return false;
    if (rule.permission !== undefined && !claimList(u.permissions).includes(rule.permission))
      return false;

    if (rule.action !== undefined || rule.subject !== undefined) {
      if (rule.action === undefined || rule.subject === undefined) return false; // incomplete rule
      const ability = await this.createAbility(user, {
        request: context.request,
      });
      if (!ability.can(rule.action, this.toSubject(rule.subject, context.resource))) return false;
    }

    if (rule.condition !== undefined) {
      const resource = context.resource;
      if (resource === null || typeof resource !== 'object') return false; // nothing to compare against
      for (const [key, expected] of Object.entries(rule.condition)) {
        const value =
          typeof expected === 'string' && expected.startsWith('$user.')
            ? getPath(user, expected.slice('$user.'.length))
            : expected;
        if (!looseEquals(getPath(resource, key), value)) return false;
      }
    }

    return true;
  }

  /** Evaluate a policy class or instance. */
  async evaluatePolicy(policy: PolicyRef, context: AuthorizationContext): Promise<boolean> {
    const instance = await this.instanceOf<AuthorizationPolicy>(policy);
    if (typeof instance?.evaluate !== 'function') {
      throw new Error('A policy must implement evaluate(context)');
    }
    return (await instance.evaluate(context)) === true;
  }

  /**
   * Obtain the resource described by @Resource().
   *
   * A resource is required by default: a loader or resolver that finds nothing, or a request that
   * does not carry the identifier, is a 404 and the handler never runs. With `optional: true` the
   * missing resource is `null` and the rules decide (a rule that needs the entity denies). A
   * request-supplied value without a trusted loader is rejected unless explicitly allowed.
   */
  async resolveResource(
    options: ResourceOptions | undefined,
    context: ExecutionContext,
    trusted: ResourceLoadContext,
  ): Promise<unknown> {
    if (!options) return null;

    const missing = (): null => {
      if (options.optional === true) return null;
      throw new NotFoundException('Resource not found');
    };

    if ('resolver' in options) {
      const resolver = await this.instanceOf<ResourceResolver>(options.resolver);
      const entity = (await resolver.resolve(context, trusted)) ?? null;
      if (entity === null) return missing();
      this.assertResourceShape(entity, context);
      return entity;
    }

    if (!['params', 'body', 'query'].includes(options.source)) {
      this.logger.error(
        `@Resource on ${context.getClass().name}.${context.getHandler().name} has an invalid ` +
          '"source" (expected params, body or query) and no resolver: access is denied.',
      );
      throw new ForbiddenException('Access denied');
    }
    const request = context.switchToHttp().getRequest();
    const source = request[options.source];
    const value = options.property ? source?.[options.property] : source;
    if (value === undefined || value === null) return missing();

    if (options.loader) {
      const loader = await this.instanceOf<ResourceLoader>(options.loader);
      const entity = await loader.load(value, context, trusted);
      if (entity === null || entity === undefined) return missing();
      this.assertResourceShape(entity, context);
      return entity;
    }
    if (options.allowUntrustedInput !== true) {
      this.logger.error(
        `@Resource({ source: '${options.source}' }) on ${context.getClass().name}.${context.getHandler().name} has no loader: ` +
          'request input is not a trusted resource, so access is denied. Add a loader or resolver ' +
          '(or set allowUntrustedInput: true if the rule validates the input itself).',
      );
      throw new ForbiddenException('Access denied');
    }
    return options.property ? { [options.property]: value } : value;
  }

  /** A loader/resolver must produce an object (or nothing). Anything else is a defect: deny. */
  private assertResourceShape(entity: unknown, context: ExecutionContext): void {
    if (entity === null || (typeof entity === 'object' && !Array.isArray(entity))) return;
    this.logger.error(
      `The resource loader/resolver of ${context.getClass().name}.${context.getHandler().name} ` +
        'returned a value that is not an object: access is denied.',
    );
    throw new ForbiddenException('Access denied');
  }

  /** Build the CASL subject for a rule: the tagged resource when available, otherwise the type. */
  toSubject(type: SubjectType, resource: unknown): unknown {
    if (resource === null || typeof resource !== 'object') return type;
    if (typeof type === 'function') {
      return resource instanceof type
        ? resource
        : Object.assign(Object.create(type.prototype), resource);
    }
    const copy = Object.assign(Object.create(Object.getPrototypeOf(resource)), resource);
    return caslSubject(type, copy);
  }

  private async instanceOf<T>(ref: unknown): Promise<T> {
    if (typeof ref !== 'function') return ref as T;
    if (!this.instances.has(ref)) {
      this.instances.set(
        ref,
        await resolveInstance(this.moduleRef, ref as Type<T>, 'authorization component'),
      );
    }
    return this.instances.get(ref) as T;
  }
}
