import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthenticatedUser, UserResolver } from '@neiore/core';
import { UsersService } from './users.service';

@Injectable()
export class AppUserResolver implements UserResolver {
  constructor(private readonly users: UsersService) {}

  async resolve(identity: AuthenticatedUser) {
    const row = await this.users.findBySubject(identity.id);
    if (!row) return null; // unknown user: 401
    if (row.suspended) throw new ForbiddenException('Account suspended'); // kept as is: 403

    return {
      id: row.id, // your application's id
      subject: identity.id,
      roles: row.roles, // from your data, not from the token
      permissions: row.permissions,
    };
  }
}
