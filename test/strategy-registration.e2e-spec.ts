import { Controller, Get, Injectable, Req, Type } from '@nestjs/common';
import passport from 'passport';
import {
  AllowAuthenticated,
  NeioreModule,
  NeiorePassportStrategy,
  UseStrategy,
  UserResolver,
  AuthenticatedUser,
  StrategyFactoryContext,
} from '../src';
import { finalizeIdentity } from '../src/extension';
import { NEIORE_PASSPORT } from '../src/common/constants';
import { bootApp, SECRET, signHs, TestApp } from './helpers';

/**
 * Registration lifecycle of custom Passport strategies, exercised through real Nest modules, the
 * real guard and real HTTP. The strategies are tiny local ones (an API key and a signed cookie-less
 * header); nothing talks to an external identity provider.
 */

type Req_ = { headers: Record<string, string | undefined> };
interface Result {
  success(user: unknown): void;
  fail(challenge?: unknown, status?: number): void;
  error(err: Error): void;
}

/** Plain Passport strategy (instance registration). */
class ApiKeyStrategy {
  name = 'api-key';
  constructor(
    private readonly keys: Record<string, string>,
    private readonly resolver?: UserResolver,
  ) {}
  authenticate(this: ApiKeyStrategy & Result, req: Req_) {
    const id = this.keys[req.headers['x-api-key'] ?? ''];
    if (!id) return this.fail('invalid api key', 401);
    finalizeIdentity({ id, provider: 'api-key' } as AuthenticatedUser, this.resolver).then(
      (user) => this.success(user),
      (error) => this.error(error),
    );
  }
}

/** Same idea, but as a Nest-style class built with NeiorePassportStrategy (DI-created). */
class Base {
  name = 'header-token';
  authenticate(this: Base & Result, req: Req_) {
    const token = req.headers['x-token'];
    if (token === 'let-me-in') return this.success({ id: 'token-user', provider: 'header-token' });
    return this.fail('no', 401);
  }
}
@Injectable()
class HeaderTokenStrategy extends NeiorePassportStrategy(
  Base as unknown as Type<object>,
  'header-token',
) {
  constructor() {
    super();
  }
}

@Controller()
class Routes {
  @AllowAuthenticated() @Get('default') byDefault(@Req() r: { user: AuthenticatedUser }) {
    return { id: r.user.id, via: r.user.provider ?? 'jwt' };
  }
  @UseStrategy('jwt') @AllowAuthenticated() @Get('jwt') jwtOnly(
    @Req() r: { user: AuthenticatedUser },
  ) {
    return { id: r.user.id };
  }
  @UseStrategy('api-key') @AllowAuthenticated() @Get('key') key(
    @Req() r: { user: AuthenticatedUser },
  ) {
    return { id: r.user.id };
  }
  @UseStrategy('header-token') @AllowAuthenticated() @Get('token') token(
    @Req() r: { user: AuthenticatedUser },
  ) {
    return { id: r.user.id };
  }
  @UseStrategy('jwt', 'api-key') @AllowAuthenticated() @Get('either') either(
    @Req() r: { user: AuthenticatedUser },
  ) {
    return { id: r.user.id };
  }
  @UseStrategy('does-not-exist') @AllowAuthenticated() @Get('unknown') unknown() {
    return 'unreachable';
  }
}

const globalPassportHas = (name: string) => {
  try {
    return (passport as unknown as { _strategy(n: string): unknown })._strategy(name) !== undefined;
  } catch {
    return false;
  }
};

const base = (extra: object = {}) => ({
  authentication: { globalGuard: true, jwt: { secret: SECRET }, ...extra },
  authorization: { enabled: false },
});

describe('custom Passport strategy registration', () => {
  let t: TestApp | undefined;
  afterEach(async () => {
    await t?.close();
    t = undefined;
  });

  it('1+4. registers an instance under its configured name and authenticates a real request', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            strategies: [{ name: 'api-key', strategy: new ApiKeyStrategy({ k1: 'svc-1' }) }],
          }),
        ),
      ],
      controllers: [Routes],
    });
    expect((await t.request('/key', { headers: { 'x-api-key': 'k1' } })).body).toEqual({
      id: 'svc-1',
    });
    expect((await t.request('/key', { headers: { 'x-api-key': 'wrong' } })).status).toBe(401);
    expect((await t.request('/key')).status).toBe(401);
  });

  it('13. a registered strategy authenticates through the global guard and shapes request.user', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            strategies: [{ name: 'api-key', strategy: new ApiKeyStrategy({ k1: 'svc-1' }) }],
          }),
        ),
      ],
      controllers: [Routes],
    });
    const ok = await t.request('/key', { headers: { 'x-api-key': 'k1' } });
    expect(ok.status).toBe(200);
  });

  it('2+3. registers through a factory, which receives the configured UserResolver', async () => {
    const received: Array<StrategyFactoryContext['userResolver']> = [];
    const resolver: UserResolver = {
      resolve: (identity) => ({ ...identity, id: `app-${identity.id}`, roles: ['svc'] }),
    };
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            userResolver: resolver,
            strategies: [
              {
                name: 'api-key',
                factory: ({ userResolver }: StrategyFactoryContext) => {
                  received.push(userResolver);
                  return new ApiKeyStrategy({ k1: 'svc-1' }, userResolver);
                },
              },
            ],
          }),
        ),
      ],
      controllers: [Routes],
    });
    expect(received).toHaveLength(1);
    expect(received[0]).toBe(resolver); // the exact configured instance
    expect((await t.request('/key', { headers: { 'x-api-key': 'k1' } })).body).toEqual({
      id: 'app-svc-1',
    });
  });

  it('2. an async factory is awaited before the application starts serving', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            strategies: [
              {
                name: 'api-key',
                factory: async () => {
                  await new Promise((r) => setImmediate(r));
                  return new ApiKeyStrategy({ k1: 'svc-async' });
                },
              },
            ],
          }),
        ),
      ],
      controllers: [Routes],
    });
    expect((await t.request('/key', { headers: { 'x-api-key': 'k1' } })).body).toEqual({
      id: 'svc-async',
    });
  });

  it('registers a strategy class through Nest dependency injection (NeiorePassportStrategy)', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({ strategies: [{ name: 'header-token', strategy: HeaderTokenStrategy }] }),
        ),
      ],
      controllers: [Routes],
    });
    expect((await t.request('/token', { headers: { 'x-token': 'let-me-in' } })).body).toEqual({
      id: 'token-user',
    });
    expect((await t.request('/token', { headers: { 'x-token': 'no' } })).status).toBe(401);
  });

  it('NeiorePassportStrategy does not touch the process-wide Passport singleton', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({ strategies: [{ name: 'header-token', strategy: HeaderTokenStrategy }] }),
        ),
      ],
      controllers: [Routes],
    });
    expect(globalPassportHas('header-token')).toBe(false);
    expect(globalPassportHas('jwt')).toBe(false);
    expect(globalPassportHas('api-key')).toBe(false);
  });

  it('5+6. duplicate and reserved names are rejected before the module is created', () => {
    const f = () => new ApiKeyStrategy({});
    expect(() =>
      NeioreModule.forRoot(
        base({
          strategies: [
            { name: 'twice', factory: f },
            { name: 'twice', factory: f },
          ],
        }),
      ),
    ).toThrow(/already used/);
    for (const reserved of ['jwt', 'session', 'local']) {
      expect(() =>
        NeioreModule.forRoot(base({ strategies: [{ name: reserved, factory: f }] })),
      ).toThrow(/reserved/);
    }
  });

  it('7. an unknown strategy name is refused: at configuration time as default, at request time via @UseStrategy', async () => {
    expect(() => NeioreModule.forRoot(base({ defaultStrategy: 'nope' }))).toThrow(
      /does not match any strategy/,
    );
    t = await bootApp({ imports: [NeioreModule.forRoot(base())], controllers: [Routes] });
    const res = await t.request('/unknown', { token: signHs() });
    expect(res.status).toBe(401); // never reaches the handler
    expect(JSON.stringify(res.body)).not.toMatch(/does-not-exist|Unknown authentication strategy/);
  });

  it('8. the configured default strategy decides what a plain route uses', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            defaultStrategy: 'api-key',
            strategies: [{ name: 'api-key', strategy: new ApiKeyStrategy({ k1: 'svc-1' }) }],
          }),
        ),
      ],
      controllers: [Routes],
    });
    expect((await t.request('/default', { headers: { 'x-api-key': 'k1' } })).status).toBe(200);
    expect((await t.request('/default', { token: signHs() })).status).toBe(401); // JWT is no longer the default
    expect((await t.request('/jwt', { token: signHs() })).status).toBe(200); // but can still be selected
  });

  it('9+14. several strategies coexist; @UseStrategy picks the intended one (first success wins for lists)', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            strategies: [
              { name: 'api-key', strategy: new ApiKeyStrategy({ k1: 'svc-1' }) },
              { name: 'header-token', strategy: HeaderTokenStrategy },
            ],
          }),
        ),
      ],
      controllers: [Routes],
    });
    const jwtHeaders = { token: signHs({ sub: 'jwt-user' }) };
    expect((await t.request('/default', jwtHeaders)).body).toMatchObject({ id: 'jwt-user' });
    expect((await t.request('/jwt', jwtHeaders)).body).toEqual({ id: 'jwt-user' });
    expect((await t.request('/key', { headers: { 'x-api-key': 'k1' } })).body).toEqual({
      id: 'svc-1',
    });
    expect((await t.request('/token', { headers: { 'x-token': 'let-me-in' } })).body).toEqual({
      id: 'token-user',
    });

    // The strategy chosen for a route is the only one consulted.
    expect((await t.request('/key', jwtHeaders)).status).toBe(401);
    expect((await t.request('/jwt', { headers: { 'x-api-key': 'k1' } })).status).toBe(401);

    // A list: either credential works.
    expect((await t.request('/either', jwtHeaders)).status).toBe(200);
    expect((await t.request('/either', { headers: { 'x-api-key': 'k1' } })).status).toBe(200);
    expect((await t.request('/either')).status).toBe(401);
  });

  it('10. separate Neiore modules (two applications) do not share a Passport registry', async () => {
    const one = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            strategies: [{ name: 'api-key', strategy: new ApiKeyStrategy({ k1: 'app-one' }) }],
          }),
        ),
      ],
      controllers: [Routes],
    });
    const two = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            strategies: [{ name: 'api-key', strategy: new ApiKeyStrategy({ k2: 'app-two' }) }],
          }),
        ),
      ],
      controllers: [Routes],
    });
    try {
      expect((await one.request('/key', { headers: { 'x-api-key': 'k1' } })).body).toEqual({
        id: 'app-one',
      });
      expect((await two.request('/key', { headers: { 'x-api-key': 'k2' } })).body).toEqual({
        id: 'app-two',
      });
      // Each application only knows its own key even though both register the name "api-key".
      expect((await one.request('/key', { headers: { 'x-api-key': 'k2' } })).status).toBe(401);
      expect((await two.request('/key', { headers: { 'x-api-key': 'k1' } })).status).toBe(401);
      expect(one.app.get(NEIORE_PASSPORT)).not.toBe(two.app.get(NEIORE_PASSPORT));
      expect(globalPassportHas('api-key')).toBe(false);
    } finally {
      await one.close();
      await two.close();
    }
  });

  it('11. strategies are removed from the module Passport instance on application shutdown', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            strategies: [{ name: 'api-key', strategy: new ApiKeyStrategy({ k1: 'svc-1' }) }],
          }),
        ),
      ],
      controllers: [Routes],
    });
    const instance = t.app.get(NEIORE_PASSPORT) as unknown as { _strategy(n: string): unknown };
    expect(instance._strategy('api-key')).toBeDefined();
    expect(instance._strategy('jwt')).toBeDefined();
    await t.close();
    t = undefined;
    expect(instance._strategy('api-key')).toBeUndefined();
    expect(instance._strategy('jwt')).toBeUndefined();
  });

  it('12. a strategy that cannot be created stops the application from starting', async () => {
    await expect(
      bootApp({
        imports: [
          NeioreModule.forRoot(
            base({
              strategies: [
                {
                  name: 'broken',
                  factory: () => {
                    throw new Error('provider misconfigured');
                  },
                },
              ],
            }),
          ),
        ],
        controllers: [Routes],
      }),
    ).rejects.toThrow(/provider misconfigured/);
  });

  it('12. so does a registration that is not a Passport strategy at all', async () => {
    await expect(
      bootApp({
        imports: [
          NeioreModule.forRoot(
            base({ strategies: [{ name: 'bad', factory: () => ({ nothing: true }) as never }] }),
          ),
        ],
        controllers: [Routes],
      }),
    ).rejects.toThrow();
  });
});
