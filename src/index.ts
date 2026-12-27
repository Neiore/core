/**
 * @neiore/core
 * Neiore: NestJS authentication & authorization built on Passport and CASL
 */

// Modules & services
export { NeioreModule, NeioreModuleOptions, NeioreModuleAsyncOptions } from './auth/auth.module';
export { NeioreAuthService, TokenPair } from './auth/auth.service';
export { AuthorizationService } from './authorization/authorization.service';

// Configuration
export {
  NeioreModuleConfig,
  AuthenticationConfig,
  AuthorizationConfig,
  JwtConfig,
  JwtTokenConfig,
  JwtAlgorithm,
  validateConfig,
} from './config/configuration';

export { NeiorePassportStrategy } from './authentication/strategies/common/passport-strategy';

// Constants (DI tokens)
export { NEIORE_MODULE_CONFIG } from './common/constants';

// Types
export {
  AuthenticatedUser,
  AuthRequest,
  JwtPayload,
  RefreshTokenStore,
  NeioreAuthStrategy,
  AuthorizationMode,
  DefaultBehavior,
  AuthenticationContext,
  AuthorizationContext,
  AuthorizationCondition,
  AuthorizationRule,
  AuthorizationOptions,
} from './common/types/auth.types';
export {
  UserResolver,
  CustomStrategyRegistration,
  StrategyFactoryContext,
  PassportStrategyLike,
  StrategyMetadata,
} from './authentication/authentication.types';
export {
  AbilityFactory,
  AbilityContext,
  AuthorizationPolicy,
  PolicyRef,
  ResourceResolver,
  ResourceLoader,
  ResourceLoadContext,
} from './authorization/authorization.types';
export { ResourceOptions } from './authorization/decorators/resource';
export { AbilityRequirement } from './authorization/decorators/check-ability';

// Guards
export { generateSecret } from './common/utils/secret.util';
export { NeioreAuthGuard } from './authentication/guards/auth.guard';
export { AuthorizationGuard } from './authorization/guards/authorization.guard';

// Decorators
export { Public } from './common/decorators/public.decorator';
export { CurrentUser } from './common/decorators/current-user.decorator';
export { UseStrategy } from './common/decorators/use-strategy.decorator';
export { Authorize } from './authorization/decorators/authorize';
export { CheckAbility } from './authorization/decorators/check-ability';
export { Roles } from './authorization/decorators/roles';
export { Permissions } from './authorization/decorators/permissions';
export { Policy } from './authorization/decorators/policy';
export { Resource } from './authorization/decorators/resource';
export { AllowAuthenticated } from './authorization/decorators/allow-authenticated';

// Errors
export {
  AuthenticationRequiredException,
  AuthenticationFailedException,
  InvalidTokenException,
  AuthorizationDeniedException,
  InsufficientPermissionsException,
} from './common/errors/auth.errors';
