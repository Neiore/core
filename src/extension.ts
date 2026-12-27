/**
 * @neiore/core/extension
 *
 * Supported building blocks for writing your own Passport strategies against the Neiore
 * authentication path, so a custom strategy reuses the single authoritative implementation:
 *
 *  - `NeiorePassportStrategy`: the base class that wires a Passport strategy to the module;
 *  - `finalizeIdentity`: runs the application's `UserResolver` on the identity your strategy produced;
 *  - `asStrategyOptions` and `claimList`: small typing and claim-normalisation helpers.
 *
 * Neiore does not authenticate against external identity providers itself: your application
 * (or a Passport strategy you choose) authenticates the identity and hands it over.
 *
 * Everything here follows semver together with the main entry point.
 */
export { NeiorePassportStrategy } from './authentication/strategies/common/passport-strategy';
export { finalizeIdentity } from './authentication/strategies/common/identity';
export { asStrategyOptions } from './authentication/strategies/common/strategy-options';
export { claimList } from './common/utils/claims.util';
export {
  CustomStrategyRegistration,
  StrategyFactoryContext,
  PassportStrategyLike,
  UserResolver,
} from './authentication/authentication.types';
export { AuthenticatedUser } from './common/types/auth.types';
