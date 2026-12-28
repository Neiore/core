import {
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Logger,
  NotFoundException,
  Param,
  UnauthorizedException,
} from '@nestjs/common';
import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import {
  AbilityFactory,
  AuthorizationPolicy,
  Authorize,
  CheckAbility,
  NeioreModule,
  Policy,
  Resource,
  ResourceLoader,
  ResourceResolver,
  Roles,
} from '../src';
import { bootApp, SECRET, signHs, TestApp } from './helpers';

/**
 * Resource resolution and failure contract (behavioural findings P1 and P2).
 *
 *  - A required resource that cannot be resolved is a 404, for loaders and resolvers alike.
 *  - `optional: true` lets the rules decide with no resource; it never bypasses them.
 *  - HttpExceptions raised by application components keep their status.
 *  - Any other error is a generic 500: logged server-side (redacted), never a 403/401, never a pass.
 */

const reached: string[] = [];
const mark = (n: string) => {
  reached.push(n);
  return n;
};
const SENSITIVE = /secret-detail|10\.0\.0\.9|hunter2|eyJ[A-Za-z0-9_-]{10,}/;

const docs: Record<string, Record<string, unknown>> = {
  mine: { id: 'mine', ownerId: 'u1' },
  theirs: { id: 'theirs', ownerId: 'u2' },
};

@Injectable()
class DocLoader implements ResourceLoader {
  load(id: unknown) {
    return docs[String(id)];
  }
}
@Injectable()
class NullLoader implements ResourceLoader {
  load() {
    return null as never;
  }
}
@Injectable()
class UndefinedLoader implements ResourceLoader {
  load() {
    return undefined as never;
  }
}
@Injectable()
class AsyncNullLoader implements ResourceLoader {
  async load() {
    return null as never;
  }
}
@Injectable()
class HttpLoader implements ResourceLoader {
  load(): never {
    throw new ForbiddenException('Document is archived');
  }
}
@Injectable()
class NotFoundLoader implements ResourceLoader {
  load(): never {
    throw new NotFoundException('No such document');
  }
}
@Injectable()
class UnauthorizedLoader implements ResourceLoader {
  load(): never {
    throw new UnauthorizedException('Session expired');
  }
}
@Injectable()
class DbDownLoader implements ResourceLoader {
  load(): never {
    throw new Error('connect ECONNREFUSED 10.0.0.9:5432 password=hunter2 secret-detail');
  }
}
@Injectable()
class TokenLeakingLoader implements ResourceLoader {
  load(): never {
    throw new Error(`upstream said: Bearer ${signHs()}`);
  }
}

@Injectable()
class OwnResolver implements ResourceResolver {
  resolve() {
    return docs.mine;
  }
}
@Injectable()
class ForeignResolver implements ResourceResolver {
  resolve() {
    return docs.theirs;
  }
}
@Injectable()
class NullResolver implements ResourceResolver {
  resolve() {
    return null as never;
  }
}
@Injectable()
class UndefinedResolver implements ResourceResolver {
  resolve() {
    return undefined as never;
  }
}
@Injectable()
class HttpResolver implements ResourceResolver {
  resolve(): never {
    throw new ForbiddenException('Account suspended');
  }
}
@Injectable()
class DbDownResolver implements ResourceResolver {
  resolve(): never {
    throw new Error('secret-detail: pool exhausted at 10.0.0.9');
  }
}

@Injectable()
class Abilities implements AbilityFactory {
  createForUser(user: { roles?: string[] }) {
    const { can, build } = new AbilityBuilder(createMongoAbility);
    if (user.roles?.includes('reader')) can('read', 'Doc');
    return build();
  }
}
@Injectable()
class BrokenAbilities implements AbilityFactory {
  createForUser(): never {
    throw new Error('secret-detail: ability backend 10.0.0.9');
  }
}
@Injectable()
class ForbiddingPolicy implements AuthorizationPolicy {
  evaluate(): boolean {
    throw new ForbiddenException('Policy says no');
  }
}
@Injectable()
class BrokenPolicy implements AuthorizationPolicy {
  evaluate(): boolean {
    throw new Error('secret-detail: policy store 10.0.0.9');
  }
}
@Injectable()
class DenyPolicy implements AuthorizationPolicy {
  evaluate() {
    return false;
  }
}

const own = { condition: { ownerId: '$user.id' } };

@Controller()
class Routes {
  // --- loaders ---
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: DocLoader })
  @Get('loader/:id')
  a(@Param('id') id: string) {
    return mark(`loader-${id}`);
  }
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: NullLoader })
  @Get('loader-null/:id')
  b() {
    return mark('loader-null');
  }
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: UndefinedLoader })
  @Get('loader-undefined/:id')
  c() {
    return mark('loader-undefined');
  }
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: AsyncNullLoader })
  @Get('loader-async-null/:id')
  c2() {
    return mark('loader-async-null');
  }
  // --- resolvers ---
  @Authorize(own)
  @Resource({ resolver: OwnResolver })
  @Get('resolver')
  d() {
    return mark('resolver');
  }
  @Authorize(own)
  @Resource({ resolver: ForeignResolver })
  @Get('resolver-foreign')
  d2() {
    return mark('resolver-foreign');
  }
  @Authorize(own)
  @Resource({ resolver: NullResolver })
  @Get('resolver-null')
  e() {
    return mark('resolver-null');
  }
  @Authorize(own)
  @Resource({ resolver: UndefinedResolver })
  @Get('resolver-undefined')
  f() {
    return mark('resolver-undefined');
  }
  // --- missing request value (no id in the query string) ---
  @Authorize(own)
  @Resource({ source: 'query', property: 'id', loader: DocLoader, allowUntrustedInput: true })
  @Get('missing-value')
  g() {
    return mark('missing-value');
  }

  // --- optional resources ---
  @Roles('reader')
  @Resource({ resolver: NullResolver, optional: true })
  @Get('optional-role')
  h() {
    return mark('optional-role');
  }
  @Authorize(own)
  @Resource({ resolver: NullResolver, optional: true })
  @Get('optional-condition')
  i() {
    return mark('optional-condition');
  }
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: DocLoader, optional: true })
  @Get('optional-loader/:id')
  j() {
    return mark('optional-loader');
  }
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: NullLoader, optional: true })
  @Get('optional-loader-null/:id')
  j2() {
    return mark('optional-loader-null');
  }
  @Roles('admin')
  @Resource({ resolver: NullResolver, optional: true })
  @Get('optional-wrong-role')
  k() {
    return mark('optional-wrong-role');
  }

  // --- application errors ---
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: HttpLoader })
  @Get('http-loader/:id')
  l() {
    return mark('http-loader');
  }
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: NotFoundLoader })
  @Get('notfound-loader/:id')
  m() {
    return mark('notfound-loader');
  }
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: UnauthorizedLoader })
  @Get('unauthorized-loader/:id')
  n() {
    return mark('unauthorized-loader');
  }
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: DbDownLoader })
  @Get('db-loader/:id')
  o() {
    return mark('db-loader');
  }
  @Authorize(own)
  @Resource({ source: 'params', property: 'id', loader: TokenLeakingLoader })
  @Get('token-loader/:id')
  o2() {
    return mark('token-loader');
  }
  @Authorize(own)
  @Resource({ resolver: HttpResolver })
  @Get('http-resolver')
  p() {
    return mark('http-resolver');
  }
  @Authorize(own)
  @Resource({ resolver: DbDownResolver })
  @Get('db-resolver')
  q() {
    return mark('db-resolver');
  }
  @Policy(ForbiddingPolicy) @Get('policy-http') r() {
    return mark('policy-http');
  }
  @Policy(BrokenPolicy) @Get('policy-broken') s() {
    return mark('policy-broken');
  }
  @Policy(DenyPolicy) @Get('policy-deny') s2() {
    return mark('policy-deny');
  }
  @CheckAbility({ action: 'read', subject: 'Doc' }) @Get('ability') u() {
    return mark('ability');
  }
  @Roles('admin') @Get('role-denied') v() {
    return mark('role-denied');
  }
}

const boot = (abilityFactory: unknown = Abilities) =>
  bootApp({
    imports: [
      NeioreModule.forRoot({
        authentication: { globalGuard: true, jwt: { secret: SECRET } },
        authorization: { enabled: true, globalGuard: true, abilityFactory },
      } as never),
    ],
    controllers: [Routes],
    providers: [
      Abilities,
      BrokenAbilities,
      DocLoader,
      NullLoader,
      UndefinedLoader,
      AsyncNullLoader,
      HttpLoader,
      NotFoundLoader,
      UnauthorizedLoader,
      DbDownLoader,
      TokenLeakingLoader,
      OwnResolver,
      ForeignResolver,
      NullResolver,
      UndefinedResolver,
      HttpResolver,
      DbDownResolver,
      ForbiddingPolicy,
      BrokenPolicy,
      DenyPolicy,
    ],
  });

describe('resource resolution and failure contract', () => {
  let t: TestApp | undefined;
  let logged: string[];
  beforeEach(() => {
    logged = [];
    jest.spyOn(Logger.prototype, 'error').mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(' '));
    });
  });
  afterEach(async () => {
    await t?.close();
    t = undefined;
    reached.length = 0;
    jest.restoreAllMocks();
  });
  const token = (claims: Record<string, unknown> = {}) =>
    signHs({ sub: 'u1', roles: ['reader'], ...claims });
  const get = (path: string, claims?: Record<string, unknown>) =>
    t!.request(path, { token: token(claims) });

  describe('P1: required resources', () => {
    beforeEach(async () => {
      t = await boot();
    });
    it('loader returning a resource: the rule decides (own 200, foreign 403)', async () => {
      expect((await get('/loader/mine')).status).toBe(200);
      expect((await get('/loader/theirs')).status).toBe(403);
    });
    it.each(['loader-null', 'loader-undefined', 'loader-async-null'])('%s: 404', async (r) => {
      const res = await get(`/${r}/x`);
      expect(res.status).toBe(404);
      expect(reached).toEqual([]);
    });
    it('resolver returning a resource: the rule decides (own 200, foreign 403)', async () => {
      expect((await get('/resolver')).status).toBe(200);
      expect((await get('/resolver-foreign')).status).toBe(403);
    });
    it.each(['resolver-null', 'resolver-undefined'])(
      '%s: 404, the same contract as loaders',
      async (r) => {
        const res = await get(`/${r}`);
        expect(res.status).toBe(404);
        expect(reached).toEqual([]);
      },
    );
    it('a loader id that does not exist and a request value that is missing are both 404', async () => {
      expect((await get('/loader/nope')).status).toBe(404);
      expect((await get('/missing-value')).status).toBe(404);
      expect(reached).toEqual([]);
    });
    it('the 404 body is generic and identical for every missing-resource path', async () => {
      const bodies = [
        (await get('/loader/nope')).body,
        (await get('/loader-null/x')).body,
        (await get('/resolver-null')).body,
      ];
      expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1);
      expect(bodies[0]).toMatchObject({ statusCode: 404 });
    });
    it('an unauthenticated caller gets 401 before any resource lookup', async () => {
      expect((await t!.request('/loader/nope')).status).toBe(401);
    });
  });

  describe('P1: optional resources', () => {
    beforeEach(async () => {
      t = await boot();
    });
    it('optional with a missing resource: role rules decide, never a bypass', async () => {
      expect((await get('/optional-role')).status).toBe(200);
      expect((await get('/optional-wrong-role')).status).toBe(403);
      expect((await get('/optional-role', { roles: ['guest'] })).status).toBe(403);
    });
    it('optional with a missing resource: a condition on the resource is not satisfied (deny)', async () => {
      expect((await get('/optional-condition')).status).toBe(403);
      expect((await get('/optional-loader-null/x')).status).toBe(403);
      expect(reached).toEqual([]);
    });
    it('optional with a found resource behaves exactly like a required one', async () => {
      expect((await get('/optional-loader/mine')).status).toBe(200);
      expect((await get('/optional-loader/theirs')).status).toBe(403);
    });
  });

  describe('P2: exception propagation', () => {
    beforeEach(async () => {
      t = await boot();
    });
    it.each([
      ['/http-loader/x', 403, 'Document is archived'],
      ['/notfound-loader/x', 404, 'No such document'],
      ['/unauthorized-loader/x', 401, 'Session expired'],
      ['/http-resolver', 403, 'Account suspended'],
      ['/policy-http', 403, 'Policy says no'],
    ])('HttpException from %s keeps status %i and message', async (path, status, message) => {
      const res = await get(path);
      expect(res.status).toBe(status);
      expect(res.body.message).toBe(message);
      expect(reached).toEqual([]);
    });
    it('explicit denial is 403', async () => {
      expect((await get('/policy-deny')).status).toBe(403);
      expect((await get('/role-denied')).status).toBe(403);
      expect((await get('/ability', { roles: ['guest'] })).status).toBe(403);
    });
    it.each(['/db-loader/x', '/db-resolver', '/policy-broken'])(
      'unexpected error from %s is a generic 500: not a 403, not a pass, no sensitive data',
      async (path) => {
        const res = await get(path);
        expect(res.status).toBe(500);
        expect(JSON.stringify(res.body)).not.toMatch(SENSITIVE);
        expect(res.body.message).toBe('Internal Server Error');
        expect(reached).toEqual([]);
        expect(logged.length).toBeGreaterThan(0); // observable server side
      },
    );
    it('logs never carry passwords, bearer tokens or JWTs', async () => {
      await get('/db-loader/x');
      await get('/token-loader/x');
      const all = logged.join('\n');
      expect(all).not.toMatch(/hunter2/);
      expect(all).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
      expect(all).toMatch(/redacted/);
    });
    it('an ability factory that throws is a 500, observable in the logs, never a pass', async () => {
      await t!.close();
      t = await boot(BrokenAbilities);
      const res = await get('/ability');
      expect(res.status).toBe(500);
      expect(JSON.stringify(res.body)).not.toMatch(SENSITIVE);
      expect(logged.join('\n')).toMatch(/ability backend/);
      expect(reached).toEqual([]);
    });
  });
});
