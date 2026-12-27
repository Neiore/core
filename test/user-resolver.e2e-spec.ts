import { Controller, ForbiddenException, Get, Inject, Injectable, Req } from '@nestjs/common';
import {
  AllowAuthenticated,
  AuthenticatedUser,
  NeioreModule,
  Roles,
  UseStrategy,
  UserResolver,
} from '../src';
import { finalizeIdentity } from '../src/extension';
import { bootApp, SECRET, signHs, TestApp } from './helpers';

/**
 * UserResolver with every identity source Neiore offers: the JWT strategy, a custom strategy
 * registered as an instance and one registered through a factory. Real modules, real HTTP.
 */

@Injectable()
class UserDirectory {
  readonly lookups: string[] = [];
  find(externalId: string) {
    this.lookups.push(externalId);
    return externalId === 'ghost'
      ? null
      : {
          appUserId: `app-${externalId}`,
          roles: ['editor'],
          permissions: ['posts:write'],
          department: 'acme',
        };
  }
}

/** Class-based resolver: constructor injection must work. */
@Injectable()
class DbResolver implements UserResolver {
  constructor(@Inject(UserDirectory) private readonly directory: UserDirectory) {}
  async resolve(identity: AuthenticatedUser) {
    const row = this.directory.find(String(identity.sub ?? identity.id));
    if (!row) return null;
    return {
      id: row.appUserId,
      externalSubject: identity.sub ?? identity.id,
      email: identity.email,
      username: identity.username,
      roles: row.roles,
      permissions: row.permissions,
      department: row.department,
      extra: { source: identity.provider ?? 'jwt' },
    };
  }
}

@Controller()
class Routes {
  @AllowAuthenticated() @Get('me') me(@Req() r: { user: unknown }) {
    return r.user;
  }
  @Roles('editor') @Get('editors') editors() {
    return 'editors-only';
  }
  @UseStrategy('custom') @AllowAuthenticated() @Get('custom') custom(@Req() r: { user: unknown }) {
    return r.user;
  }
  @UseStrategy('factory') @AllowAuthenticated() @Get('factory') viaFactory(
    @Req() r: { user: unknown },
  ) {
    return r.user;
  }
}

/** Minimal Passport strategy producing an identity and running the shared resolver. */
const headerStrategy = (name: string, resolver?: UserResolver) => ({
  name,
  authenticate(
    this: { success(u: unknown): void; fail(c: string, s: number): void; error(e: Error): void },
    req: { headers: Record<string, string> },
  ) {
    const subject = req.headers['x-subject'];
    if (!subject) return this.fail('missing subject', 401);
    const identity = {
      id: subject,
      email: 'a@acme.test',
      username: 'alice',
      provider: name,
    } as AuthenticatedUser;
    finalizeIdentity(identity, resolver).then(
      (u) => this.success(u),
      (e) => this.error(e),
    );
  },
});

describe('UserResolver', () => {
  let t: TestApp | undefined;
  afterEach(async () => {
    await t?.close();
    t = undefined;
  });
  const calls: AuthenticatedUser[] = [];

  const boot = (auth: Record<string, unknown>, extra: { providers?: unknown[] } = {}) =>
    bootApp({
      imports: [
        NeioreModule.forRoot({
          authentication: { globalGuard: true, jwt: { secret: SECRET }, ...auth },
          authorization: { enabled: true, globalGuard: true },
        } as never),
      ],
      controllers: [Routes],
      providers: [UserDirectory, ...((extra.providers ?? []) as never[])],
    });

  beforeEach(() => {
    calls.length = 0;
  });

  describe('A. no resolver configured', () => {
    it('returns the JWT identity: claims plus `id` taken from sub (a claim cannot override it)', async () => {
      t = await boot({});
      const res = await t.request('/me', {
        token: signHs({ sub: 'u7', id: 'forged', email: 'x@y.test' }),
      });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: 'u7', sub: 'u7', email: 'x@y.test', roles: ['user'] });
    });
  });

  describe('B. class resolver (dependency injection)', () => {
    it('is created by Nest with its dependencies and invoked for every authenticated identity', async () => {
      t = await boot({ userResolver: DbResolver }, { providers: [DbResolver] });
      const directory = t.app.get(UserDirectory);
      const res = await t.request('/me', { token: signHs({ sub: 'u1', email: 'u1@acme.test' }) });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: 'app-u1',
        externalSubject: 'u1',
        email: 'u1@acme.test',
        roles: ['editor'],
        permissions: ['posts:write'],
        department: 'acme',
        extra: { source: 'jwt' },
      });
      expect(directory.lookups).toEqual(['u1']);
    });

    it('the mapped roles are what authorization sees (application roles, not token roles)', async () => {
      t = await boot({ userResolver: DbResolver }, { providers: [DbResolver] });
      // The token claims no editor role; the application directory grants it.
      const res = await t.request('/editors', { token: signHs({ sub: 'u1', roles: [] }) });
      expect(res.status).toBe(200);
    });
  });

  describe('B2. class resolver that Nest cannot build', () => {
    it('stops the application from starting instead of running without a resolver', async () => {
      // DbResolver needs UserDirectory, which the AuthenticationModule cannot see: register the
      // resolver as a provider of your own module (documented) so its dependencies resolve.
      await expect(boot({ userResolver: DbResolver })).rejects.toThrow(
        /resolve dependencies of the DbResolver/,
      );
    });
  });

  describe('C. instance resolver', () => {
    it('uses the exact instance, without cloning', async () => {
      const resolver: UserResolver = {
        resolve(identity) {
          calls.push(identity);
          return { ...identity, id: `inst-${identity.id}`, via: this === resolver };
        },
      };
      t = await boot({ userResolver: resolver });
      const res = await t.request('/me', { token: signHs({ sub: 'u2' }) });
      expect(res.body).toMatchObject({ id: 'inst-u2', via: true }); // `this` was the configured object
      expect(calls).toHaveLength(1);
    });
  });

  describe('D. identity sources', () => {
    const seen: Array<{ provider?: unknown; id: string }> = [];
    const resolver: UserResolver = {
      resolve(identity) {
        seen.push({ provider: identity.provider, id: identity.id });
        return { ...identity, id: `app-${identity.id}`, mapped: true };
      },
    };
    beforeEach(() => {
      seen.length = 0;
    });

    it('JWT, a custom strategy instance and a factory-built strategy all reach the same resolver', async () => {
      t = await boot({
        userResolver: resolver,
        strategies: [
          { name: 'custom', strategy: headerStrategy('custom', resolver) },
          {
            name: 'factory',
            factory: ({ userResolver }: { userResolver?: UserResolver }) =>
              headerStrategy('factory', userResolver),
          },
        ],
      });
      expect((await t.request('/me', { token: signHs({ sub: 'j1' }) })).body).toMatchObject({
        id: 'app-j1',
        mapped: true,
      });
      expect((await t.request('/custom', { headers: { 'x-subject': 'c1' } })).body).toMatchObject({
        id: 'app-c1',
        mapped: true,
      });
      expect((await t.request('/factory', { headers: { 'x-subject': 'f1' } })).body).toMatchObject({
        id: 'app-f1',
        mapped: true,
      });
      expect(seen).toEqual([
        { provider: undefined, id: 'j1' },
        { provider: 'custom', id: 'c1' },
        { provider: 'factory', id: 'f1' },
      ]);
    });
  });

  describe('F. users that cannot be established', () => {
    const resolvers: Array<[string, () => unknown]> = [
      ['null', () => null],
      ['undefined', () => undefined],
      ['a string', () => 'admin'],
      ['a number', () => 1],
      ['true', () => true],
      ['an array', () => [{ id: 'x' }]],
    ];

    it.each(resolvers)('%s => 401, handler never reached, nothing leaks', async (_name, result) => {
      t = await boot({ userResolver: { resolve: result } });
      const res = await t.request('/me', { token: signHs({ sub: 'u1' }) });
      expect(res.status).toBe(401);
      expect(JSON.stringify(res.body)).not.toMatch(/10\.9\.8\.7|hunter2|boom|db down/);
    });

    // An infrastructure failure in the application's resolver is not a credential problem: it is a
    // generic 500 (logged server-side, redacted), never a success and never an invented 401.
    it.each([
      [
        'a rejected promise',
        () => Promise.reject(new Error('db down at 10.9.8.7:5432 password=hunter2')),
      ],
      [
        'a thrown error',
        () => {
          throw new Error('boom at 10.9.8.7');
        },
      ],
    ])('%s => generic 500, handler never reached, nothing leaks', async (_name, result) => {
      t = await boot({ userResolver: { resolve: result } });
      const res = await t.request('/me', { token: signHs({ sub: 'u1' }) });
      expect(res.status).toBe(500);
      expect(JSON.stringify(res.body)).not.toMatch(/10\.9\.8\.7|hunter2|boom|db down/);
    });

    it('an HttpException thrown by the resolver keeps its status', async () => {
      t = await boot({
        userResolver: {
          resolve: () => {
            throw new ForbiddenException('Account suspended');
          },
        },
      });
      const res = await t.request('/me', { token: signHs({ sub: 'u1' }) });
      expect(res.status).toBe(403);
      expect(res.body.message).toBe('Account suspended');
    });

    it('applies equally to custom strategies: a failing resolver never yields an authenticated request', async () => {
      const failing: UserResolver = { resolve: () => null };
      t = await boot({
        userResolver: failing,
        strategies: [{ name: 'custom', strategy: headerStrategy('custom', failing) }],
      });
      expect((await t.request('/custom', { headers: { 'x-subject': 'ghost' } })).status).toBe(401);
    });

    it('a directory miss (application user not found) is a 401', async () => {
      t = await boot({ userResolver: DbResolver }, { providers: [DbResolver] });
      expect((await t.request('/me', { token: signHs({ sub: 'ghost' }) })).status).toBe(401);
    });

    it('malformed identity data never reaches the resolver', async () => {
      const resolve = jest.fn((i: AuthenticatedUser) => i);
      t = await boot({ userResolver: { resolve } });
      for (const sub of [undefined, 42, '', {}, ['a']]) {
        const token = signHs({ sub: sub as never });
        const res = await t.request('/me', { token });
        expect(res.status).toBe(401);
      }
      expect(resolve).not.toHaveBeenCalled();
    });
  });
});
