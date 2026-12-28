import { UnauthorizedException } from '@nestjs/common';
import { AuthenticatedUser } from '../../../common/types/auth.types';
import { UserResolver } from '../../authentication.types';

/**
 * Run the application's UserResolver (if any) on an authenticated identity.
 *
 * The resolver returns the application's own user, or null/undefined when the identity cannot be
 * resolved (the request is then rejected with 401).
 */
export async function finalizeIdentity(
  identity: AuthenticatedUser,
  resolver?: UserResolver,
): Promise<AuthenticatedUser> {
  if (!resolver) return identity;
  const user = await resolver.resolve(identity);
  // Fail closed: only an object can be an application user. A string, number or array returned by a
  // faulty resolver would otherwise be truthy and authenticate the request.
  if (!user || typeof user !== 'object' || Array.isArray(user)) {
    throw new UnauthorizedException('Unable to resolve user');
  }
  return user;
}
