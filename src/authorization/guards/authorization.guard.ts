import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { NEIORE_MODULE_CONFIG } from '../../common/constants';
import { ValidatedNeioreModuleConfig } from '../../config/configuration';
import { AuthorizationContext, AuthorizationOptions } from '../../common/types/auth.types';
import { failClosed } from '../../common/utils/failure.util';
import { claimList } from '../../common/utils/claims.util';
import { AuthorizationService } from '../authorization.service';
import { PolicyRef } from '../authorization.types';
import {
  AUTHORIZE_KEY,
  CHECK_ABILITY_KEY,
  AbilityRequirement,
  ROLES_KEY,
  PERMISSIONS_KEY,
  POLICY_KEY,
  RESOURCE_KEY,
  ResourceOptions,
  ALLOW_AUTHENTICATED_KEY,
} from '../decorators';

/**
 * AuthorizationGuard - evaluates roles, permissions, @Authorize rules, CASL abilities and policies.
 *
 * It fails closed: a route that declares no authorization metadata is denied unless it uses
 * @AllowAuthenticated(), @Public(), or `authorization.defaultBehavior` is `allow-authenticated`.
 * It must run after the authentication guard (the user is read from the request).
 */
@Injectable()
export class AuthorizationGuard implements CanActivate {
  constructor(
    protected readonly reflector: Reflector,
    protected readonly authorizationService: AuthorizationService,
    @Inject(NEIORE_MODULE_CONFIG) protected readonly config: ValidatedNeioreModuleConfig,
  ) {}

  private readonly logger = new Logger(AuthorizationGuard.name);

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      return await this.authorize(context);
    } catch (error) {
      // HttpExceptions (403 denials, 404 for a missing resource, anything the application chose)
      // keep their status. Any other failure of an application-provided component is logged
      // (redacted) and answered with a generic 500: never a success, never a disguised 403.
      return failClosed(
        this.logger,
        `Authorization of ${context.getClass().name}.${context.getHandler().name}`,
        error,
      );
    }
  }

  private async authorize(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const meta = <T>(key: string) => this.reflector.getAllAndOverride<T>(key, targets);

    if (meta<boolean>(IS_PUBLIC_KEY)) return true;
    if (!this.config.authorization.enabled) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user) throw new UnauthorizedException('Authentication required');

    const roles = meta<string[]>(ROLES_KEY) ?? [];
    const permissions = meta<string[]>(PERMISSIONS_KEY) ?? [];
    const authorize = meta<AuthorizationOptions>(AUTHORIZE_KEY);
    const abilities = meta<AbilityRequirement[]>(CHECK_ABILITY_KEY) ?? [];
    const policies = meta<PolicyRef[]>(POLICY_KEY) ?? [];

    const hasRules =
      roles.length > 0 ||
      permissions.length > 0 ||
      !!authorize ||
      abilities.length > 0 ||
      policies.length > 0;
    if (!hasRules) {
      if (
        meta<boolean>(ALLOW_AUTHENTICATED_KEY) ||
        this.config.authorization.defaultBehavior === 'allow-authenticated'
      ) {
        return true;
      }
      throw new ForbiddenException('Access denied');
    }

    if (roles.length > 0 && !roles.some((role) => claimList(user.roles).includes(role))) {
      throw new ForbiddenException('Insufficient role permissions');
    }
    if (
      permissions.length > 0 &&
      !permissions.every((p) => claimList(user.permissions).includes(p))
    ) {
      throw new ForbiddenException('Insufficient permissions');
    }

    const needsResource = !!authorize || abilities.length > 0 || policies.length > 0;
    const resource = needsResource
      ? await this.authorizationService.resolveResource(
          meta<ResourceOptions>(RESOURCE_KEY),
          context,
          { user },
        )
      : null;

    const authContext: AuthorizationContext = { user, request, resource };

    if (
      authorize &&
      !(await this.authorizationService.evaluateRules(user, authorize, authContext))
    ) {
      throw new ForbiddenException('Authorization denied');
    }

    for (const { action, subject } of abilities) {
      const allowed = await this.authorizationService.can(
        user,
        action,
        this.authorizationService.toSubject(subject, resource),
        { request },
      );
      if (!allowed) throw new ForbiddenException('Insufficient permissions for this action');
    }

    for (const policy of policies) {
      if (!(await this.authorizationService.evaluatePolicy(policy, authContext))) {
        throw new ForbiddenException('Policy check failed');
      }
    }

    return true;
  }
}

/**
 * Registered as APP_GUARD by NeioreModule. Active only when `authorization.enabled` and
 * `authorization.globalGuard` are true (evaluated at runtime, so it works with forRootAsync).
 */
@Injectable()
export class GlobalAuthorizationGuard extends AuthorizationGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const { enabled, globalGuard } = this.config.authorization;
    if (!enabled || !globalGuard) return true;
    return super.canActivate(context);
  }
}
