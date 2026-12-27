import { Controller, Get, Injectable, Param, UseGuards } from '@nestjs/common';
import { createMongoAbility, AbilityBuilder } from '@casl/ability';
import {
  AbilityFactory,
  AllowAuthenticated,
  NeioreModule,
  AuthorizationGuard,
  AuthorizationPolicy,
  Authorize,
  CheckAbility,
  Permissions,
  Policy,
  ResourceLoader,
  ResourceResolver,
  Roles,
} from '../src';
import { Resource } from '../src/authorization/decorators/resource';
import { bootApp, SECRET, signHs, TestApp } from './helpers';

/**
 * Every failure mode of the authorization layer must end in a denial. "Denial" means a 4xx/5xx
 * answer, never a 2xx, and the protected handler must not run. Internal messages never reach the
 * client.
 */

const reached: string[] = [];
const LEAK = /secret-detail|10\.0\.0\.9|stack|at Object/i;

@Injectable()
class GoodAbilities implements AbilityFactory {
  createForUser(user: { roles?: string[] }) {
    const { can, build } = new AbilityBuilder(createMongoAbility);
    if (user.roles?.includes('reader')) can('read', 'Doc');
    return build();
  }
}
@Injectable()
class ThrowingAbilities implements AbilityFactory {
  createForUser(): never {
    throw new Error('secret-detail: ability backend at 10.0.0.9 down');
  }
}
@Injectable()
class UndefinedAbilities implements AbilityFactory {
  createForUser() {
    return undefined as never;
  }
}
@Injectable()
class EmptyObjectAbilities implements AbilityFactory {
  createForUser() {
    return {} as never;
  }
}

@Injectable()
class ThrowingPolicy implements AuthorizationPolicy {
  evaluate(): boolean {
    throw new Error('secret-detail');
  }
}
@Injectable()
class RejectingPolicy implements AuthorizationPolicy {
  evaluate(): Promise<boolean> {
    return Promise.reject(new Error('secret-detail'));
  }
}
@Injectable()
class TruthyStringPolicy implements AuthorizationPolicy {
  evaluate() {
    return 'yes' as never;
  }
}
@Injectable()
class UndefinedPolicy implements AuthorizationPolicy {
  evaluate() {
    return undefined as never;
  }
}
@Injectable()
class NumberPolicy implements AuthorizationPolicy {
  evaluate() {
    return 1 as never;
  }
}
@Injectable()
class AllowPolicy implements AuthorizationPolicy {
  evaluate() {
    return true;
  }
}

const docs: Record<string, Record<string, unknown>> = {
  d1: { id: 'd1', ownerId: 'u1' },
  noowner: { id: 'noowner' },
};
@Injectable()
class DocLoader implements ResourceLoader {
  load(id: unknown) {
    return docs[String(id)];
  }
}
@Injectable()
class ThrowingLoader implements ResourceLoader {
  load(): never {
    throw new Error('secret-detail: db 10.0.0.9');
  }
}
@Injectable()
class StringResolver implements ResourceResolver {
  resolve() {
    return 'not-an-object';
  }
}
@Injectable()
class ArrayResolver implements ResourceResolver {
  resolve() {
    return [{ ownerId: 'u1' }];
  }
}
@Injectable()
class ThrowingResolver implements ResourceResolver {
  resolve(): never {
    throw new Error('secret-detail');
  }
}

const mark = (name: string) => {
  reached.push(name);
  return name;
};

@Controller()
class Routes {
  @Roles('admin') @Get('role') role() {
    return mark('role');
  }
  @Permissions('posts:delete') @Get('permission') permission() {
    return mark('permission');
  }
  @CheckAbility({ action: 'read', subject: 'Doc' }) @Get('ability') ability() {
    return mark('ability');
  }

  @Policy(ThrowingPolicy) @Get('policy-throws') p1() {
    return mark('p1');
  }
  @Policy(RejectingPolicy) @Get('policy-rejects') p2() {
    return mark('p2');
  }
  @Policy(TruthyStringPolicy) @Get('policy-string') p3() {
    return mark('p3');
  }
  @Policy(UndefinedPolicy) @Get('policy-undefined') p4() {
    return mark('p4');
  }
  @Policy(NumberPolicy) @Get('policy-number') p5() {
    return mark('p5');
  }
  @Policy({} as never) @Get('policy-not-a-policy') p6() {
    return mark('p6');
  }
  @Policy(AllowPolicy) @Get('policy-ok') p7() {
    return mark('p7');
  }

  @Authorize({ condition: { ownerId: '$user.id' } })
  @Resource({ source: 'params', property: 'id', loader: ThrowingLoader })
  @Get('loader-throws/:id')
  l1() {
    return mark('l1');
  }

  @Authorize({ condition: { ownerId: '$user.id' } })
  @Resource({ source: 'params', property: 'id', loader: DocLoader })
  @Get('doc/:id')
  doc(@Param('id') id: string) {
    return mark(`doc-${id}`);
  }

  @Authorize({ condition: { ownerId: '$user.id' } })
  @Resource({ resolver: StringResolver })
  @Get('resolver-string')
  r1() {
    return mark('r1');
  }
  @CheckAbility({ action: 'read', subject: 'Doc' })
  @Resource({ resolver: StringResolver })
  @Get('resolver-string-ability')
  r1b() {
    return mark('r1b');
  }
  @Authorize({ condition: { ownerId: '$user.id' } })
  @Resource({ resolver: ArrayResolver })
  @Get('resolver-array')
  r2() {
    return mark('r2');
  }
  @Authorize({ condition: { ownerId: '$user.id' } })
  @Resource({ resolver: ThrowingResolver })
  @Get('resolver-throws')
  r3() {
    return mark('r3');
  }

  @Authorize({ condition: { ownerId: '$user.id' } })
  @Resource({ source: 'query', property: 'ownerId' })
  @Get('untrusted')
  untrusted() {
    return mark('untrusted');
  }
  @Authorize({ condition: { ownerId: '$user.id' } })
  @Resource({ source: 'query', property: 'ownerId', allowUntrustedInput: true })
  @Get('untrusted-allowed')
  untrustedAllowed() {
    return mark('untrusted-allowed');
  }

  @Authorize({}) @Get('empty-authorize') e1() {
    return mark('e1');
  }
  @Authorize({ anyOf: [] }) @Get('empty-anyof') e2() {
    return mark('e2');
  }
  @Authorize({ allOf: [] }) @Get('empty-allof') e3() {
    return mark('e3');
  }
  @Roles() @Get('empty-roles') e4() {
    return mark('e4');
  }
  @Authorize({ condition: { ownerId: '$user.id' } })
  @Resource({ source: 'bogus' as never, property: 'id', loader: DocLoader })
  @Get('bad-source/:id')
  e5() {
    return mark('e5');
  }
  @Authorize({ action: 'read' } as never) @Get('incomplete-casl') e6() {
    return mark('e6');
  }

  @AllowAuthenticated() @Get('open') open() {
    return mark('open');
  }
  @Get('plain') plain() {
    return mark('plain');
  }
}

@Controller('guard-only')
@UseGuards(AuthorizationGuard) // no authentication guard in front of it
class GuardOnly {
  @Roles('admin') @Get() get() {
    return mark('guard-only');
  }
}

const boot = (
  authz: Record<string, unknown> = {},
  providers: unknown[] = [],
  controllers: unknown[] = [Routes],
) =>
  bootApp({
    imports: [
      NeioreModule.forRoot({
        authentication: { globalGuard: true, jwt: { secret: SECRET } },
        authorization: { enabled: true, globalGuard: true, ...authz },
      } as never),
    ],
    controllers: controllers as never[],
    providers: [
      GoodAbilities,
      ThrowingAbilities,
      UndefinedAbilities,
      EmptyObjectAbilities,
      ThrowingPolicy,
      RejectingPolicy,
      TruthyStringPolicy,
      UndefinedPolicy,
      NumberPolicy,
      AllowPolicy,
      DocLoader,
      ThrowingLoader,
      StringResolver,
      ArrayResolver,
      ThrowingResolver,
      ...(providers as never[]),
    ],
  });

describe('fail-closed authorization', () => {
  let t: TestApp | undefined;
  afterEach(async () => {
    await t?.close();
    t = undefined;
    reached.length = 0;
  });
  const user = (claims: Record<string, unknown> = {}) =>
    signHs({ sub: 'u1', roles: ['reader'], ...claims });

  const expectDenied = async (path: string, token = user(), allowed: number[] = [403]) => {
    const res = await t!.request(path, { token });
    expect(allowed).toContain(res.status);
    expect(res.status).not.toBeLessThan(400);
    expect(JSON.stringify(res.body)).not.toMatch(LEAK);
    expect(reached).toEqual([]); // the protected handler never ran
    return res;
  };

  it('1. no authenticated user: 401 from the global guard, and from the authorization guard on its own', async () => {
    t = await boot({ abilityFactory: GoodAbilities }, [], [Routes, GuardOnly]);
    expect((await t.request('/role')).status).toBe(401);
    // Authorization alone (the app forgot the authentication guard): still no access.
    const res = await t.request('/guard-only');
    expect([401]).toContain(res.status); // global authn guard answers first; never a 2xx
    expect(reached).toEqual([]);
  });

  it('2. no ability factory configured: CASL checks deny', async () => {
    t = await boot();
    await expectDenied('/ability');
  });

  it('3+4. missing role and missing permission', async () => {
    t = await boot({ abilityFactory: GoodAbilities });
    await expectDenied('/role');
    await expectDenied('/permission', user({ permissions: ['posts:read'] }));
  });

  it('routes without any rule are denied, unless explicitly opened', async () => {
    t = await boot({ abilityFactory: GoodAbilities });
    await expectDenied('/plain');
    expect((await t.request('/open', { token: user() })).status).toBe(200);
  });

  it('5. an ability factory that throws denies and hides the cause', async () => {
    t = await boot({ abilityFactory: ThrowingAbilities });
    await expectDenied('/ability', user(), [403, 500]);
  });

  it.each([
    ['undefined', UndefinedAbilities],
    ['an empty object', EmptyObjectAbilities],
  ])('6. an ability factory that returns %s denies', async (_name, factory) => {
    t = await boot({ abilityFactory: factory });
    await expectDenied('/ability', user(), [403, 500]);
  });

  it('7-9. policies that throw, reject or return a non-true value deny', async () => {
    t = await boot();
    await expectDenied('/policy-throws', user(), [403, 500]);
    await expectDenied('/policy-rejects', user(), [403, 500]);
    await expectDenied('/policy-string');
    await expectDenied('/policy-undefined');
    await expectDenied('/policy-number');
    await expectDenied('/policy-not-a-policy', user(), [403, 500]);
    expect((await t.request('/policy-ok', { token: user() })).status).toBe(200); // control
  });

  it('10. a resource loader that throws denies and hides the cause', async () => {
    t = await boot();
    await expectDenied('/loader-throws/d1', user(), [403, 500]);
  });

  it('11. a resource that does not exist is a 404, never a pass', async () => {
    t = await boot();
    await expectDenied('/doc/missing', user(), [404]);
    expect((await t.request('/doc/d1', { token: user() })).status).toBe(200); // control: own doc
  });

  it('12. a resolver that returns invalid data (string, array) or throws denies', async () => {
    t = await boot({ abilityFactory: GoodAbilities });
    await expectDenied('/resolver-string');
    await expectDenied('/resolver-string-ability');
    await expectDenied('/resolver-array');
    await expectDenied('/resolver-throws', user(), [403, 500]);
  });

  it('13. a resource without an owner is not owned by anybody', async () => {
    t = await boot();
    await expectDenied('/doc/noowner');
  });

  it('14+15. client-supplied "resources" are refused unless explicitly allowed', async () => {
    t = await boot();
    await expectDenied('/untrusted?ownerId=u1');
    const allowed = await t.request('/untrusted-allowed?ownerId=u1', { token: user() });
    expect(allowed.status).toBe(200);
    // Even when allowed, the rule itself still has to pass.
    reached.length = 0;
    await expectDenied('/untrusted-allowed?ownerId=someone-else');
  });

  it('16. invalid decorator configuration denies', async () => {
    t = await boot({ abilityFactory: GoodAbilities });
    await expectDenied('/empty-authorize');
    await expectDenied('/empty-anyof');
    await expectDenied('/empty-allof');
    await expectDenied('/empty-roles');
    await expectDenied('/bad-source/d1');
    await expectDenied('/incomplete-casl');
  });

  it('keeps 403 for rule failures and 404 for missing resources (resource privacy)', async () => {
    t = await boot();
    expect((await t.request('/doc/missing', { token: user() })).status).toBe(404);
    expect(
      (await t.request('/doc/d1', { token: signHs({ sub: 'someone-else', roles: [] }) })).status,
    ).toBe(403);
  });
});
