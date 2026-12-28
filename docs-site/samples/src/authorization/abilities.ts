import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { Injectable } from '@nestjs/common';
import { AbilityFactory } from '@neiore/core';

@Injectable()
export class AppAbilities implements AbilityFactory {
  createForUser(user: { id: string; roles?: string[] }) {
    const { can, build } = new AbilityBuilder(createMongoAbility);
    can('read', 'Article');
    can('update', 'Article', { authorId: user.id }); // ownership rule
    if (user.roles?.includes('admin')) can('manage', 'all');
    return build();
  }
}
