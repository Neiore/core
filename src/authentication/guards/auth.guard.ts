import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Authenticator } from 'passport';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { AUTH_STRATEGY_KEY } from '../../common/decorators/use-strategy.decorator';
import { NEIORE_MODULE_CONFIG, NEIORE_PASSPORT } from '../../common/constants';
import { ValidatedNeioreModuleConfig } from '../../config/configuration';
import { describeError, redact } from '../../common/utils/failure.util';

/**
 * NeioreAuthGuard - authentication guard built on Passport.
 *
 * - Skips routes marked with @Public() (unless they also select a strategy with @UseStrategy()).
 * - Uses the strategy chosen with @UseStrategy(...), or `authentication.defaultStrategy`.
 * - Responds 401 for any authentication failure; misconfiguration is logged server-side.
 * - Authenticates through the Passport instance of its own Neiore module, never the global singleton.
 *
 * Usage:
 *   @UseGuards(NeioreAuthGuard)
 *   @UseStrategy('custom') @UseGuards(NeioreAuthGuard)
 */
@Injectable()
export class NeioreAuthGuard implements CanActivate {
  private readonly logger = new Logger(NeioreAuthGuard.name);

  constructor(
    protected readonly reflector: Reflector,
    @Optional()
    @Inject(NEIORE_MODULE_CONFIG)
    protected readonly config?: ValidatedNeioreModuleConfig,
    @Optional() @Inject(NEIORE_PASSPORT) protected readonly passport?: Authenticator,
  ) {}

  protected get defaultStrategy(): string {
    return this.config?.authentication?.defaultStrategy || 'jwt';
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];

    const selected = this.reflector.getAllAndOverride<string | string[]>(
      AUTH_STRATEGY_KEY,
      targets,
    );

    // @Public() skips authentication, unless a strategy was chosen explicitly with @UseStrategy():
    // that combination is exempt from the global guard but must still run its strategy.
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) &&
      selected === undefined
    ) {
      return true;
    }

    const strategies = selected ?? this.defaultStrategy;
    const key = Array.isArray(strategies) ? strategies.join(',') : strategies;

    if (!this.passport) {
      this.logger.error(
        'NeioreAuthGuard used outside an Neiore module: no Passport instance available',
      );
      throw new UnauthorizedException('Authentication failed');
    }
    const passport = this.passport;
    const http = context.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();

    try {
      // Same contract as the @nestjs/passport guard: session-less, user attached as `request.user`.
      // A strategy that answers the response itself (a redirect) never calls back.
      const user = await new Promise<unknown>((resolve, reject) => {
        passport.authenticate(
          strategies,
          { session: false },
          (err: unknown, authenticated: unknown, info: unknown) => {
            request.authInfo = info;
            if (err || !authenticated) return reject(err || new UnauthorizedException());
            resolve(authenticated);
          },
        )(request, response, (err?: unknown) => (err ? reject(err) : resolve(undefined)));
      });
      if (user !== undefined) request.user = user;
      return true;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      // Selecting a strategy that is not registered is a configuration mistake, not an outage.
      if (/^Unknown authentication strategy/.test((error as Error)?.message ?? '')) {
        this.logger.error(`Authentication error for strategy "${key}": ${describeError(error)}`);
        throw new UnauthorizedException('Authentication failed');
      }
      // An unexpected failure of an application-provided component (a UserResolver or a custom
      // strategy that threw something that is not an HttpException) is not a credential problem:
      // it is logged (redacted) and answered with a generic 500, never with a success.
      this.logger.error(
        `Authentication error for strategy "${key}": ${describeError(error)}`,
        error instanceof Error && error.stack ? redact(error.stack) : undefined,
      );
      throw new InternalServerErrorException();
    }
  }
}

/**
 * Registered as APP_GUARD by NeioreModule. Active only when `authentication.globalGuard` is true,
 * which is evaluated at runtime so it also works with forRootAsync.
 */
@Injectable()
export class GlobalAuthGuard extends NeioreAuthGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.config?.authentication?.globalGuard) {
      return true;
    }
    // Public routes are never blocked by the global guard; routes that also use
    // `@UseGuards(NeioreAuthGuard)` + `@UseStrategy()` run their strategy through that explicit guard.
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }
    return super.canActivate(context);
  }
}
