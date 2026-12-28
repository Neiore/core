import {
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  OnModuleDestroy,
  Req,
  Scope,
  Type,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AllowAuthenticated,
  AuthenticatedUser,
  NeioreModule,
  NeiorePassportStrategy,
  UseStrategy,
  UserResolver,
} from '../src';
import { finalizeIdentity } from '../src/extension';
import { bootApp, SECRET, signHs, TestApp } from './helpers';

/**
 * Behavioural finding P3: a custom strategy given as a class is built by the consuming
 * application's own Nest container, so it can inject the application's providers. Real Nest
 * application, real HTTP.
 */

type Req_ = { headers: Record<string, string | undefined> };
interface Result {
  success(user: unknown): void;
  fail(challenge?: unknown, status?: number): void;
  error(err: Error): void;
}

// --- application-owned abstractions ---
interface AccountRepository {
  findByKey(key: string): Promise<{ id: string; roles: string[] } | undefined>;
}
const ACCOUNTS = Symbol('ACCOUNTS');
@Injectable()
class InMemoryAccounts implements AccountRepository {
  private readonly rows: Record<string, { id: string; roles: string[] }> = {
    'key-1': { id: 'acct-1', roles: ['reader'] },
  };
  async findByKey(key: string) {
    return this.rows[key];
  }
}
@Injectable()
class AppSettings {
  readonly headerName = 'x-account-key';
}
@Injectable()
class AuditService {
  readonly seen: string[] = [];
  record(id: string) {
    this.seen.push(id);
  }
}

class HeaderKeyBase {
  name = 'header-key';
  authenticate(this: HeaderKeyBase & Result, _req: Req_) {
    this.fail('placeholder', 401);
  }
}

/** Injects a service, a config provider and a repository behind a token. */
@Injectable()
class AccountKeyStrategy extends NeiorePassportStrategy(
  HeaderKeyBase as unknown as Type<object>,
  'account-key',
) {
  destroyed = 0;
  constructor(
    @Inject(ACCOUNTS) private readonly accounts: AccountRepository,
    private readonly settings: AppSettings,
    private readonly audit: AuditService,
  ) {
    super();
  }
  authenticate(this: AccountKeyStrategy & Result, req: Req_) {
    const key = req.headers[this.settings.headerName];
    void this.accounts.findByKey(key ?? '').then(
      (account) => {
        if (!account) return this.fail('unknown key', 401);
        this.audit.record(account.id);
        this.success({ id: account.id, roles: account.roles, provider: 'account-key' });
      },
      (error) => this.error(error),
    );
  }
}

@Injectable()
class LifecycleStrategy
  extends NeiorePassportStrategy(HeaderKeyBase as unknown as Type<object>, 'lifecycle')
  implements OnModuleDestroy
{
  static created = 0;
  static destroyed = 0;
  constructor(private readonly audit: AuditService) {
    super();
    LifecycleStrategy.created++;
  }
  authenticate(this: LifecycleStrategy & Result) {
    this.success({ id: 'life' });
  }
  onModuleDestroy() {
    LifecycleStrategy.destroyed++;
  }
}

/** UserResolver that injects an application repository. */
@Injectable()
class AccountResolver implements UserResolver {
  constructor(@Inject(ACCOUNTS) private readonly accounts: AccountRepository) {}
  async resolve(identity: AuthenticatedUser) {
    const row = await this.accounts.findByKey(String(identity.id));
    return row ? { ...identity, id: row.id, roles: row.roles } : null;
  }
}

@Injectable()
class NeedsMissingProvider extends NeiorePassportStrategy(
  HeaderKeyBase as unknown as Type<object>,
  'needs-missing',
) {
  constructor(@Inject('NOT_REGISTERED_ANYWHERE') _dep: unknown) {
    super();
  }
}
@Injectable({ scope: Scope.REQUEST })
class RequestScopedStrategy extends NeiorePassportStrategy(
  HeaderKeyBase as unknown as Type<object>,
  'scoped',
) {
  constructor() {
    super();
  }
}

@Controller()
class Routes {
  @UseStrategy('account-key')
  @AllowAuthenticated()
  @Get('account')
  account(@Req() r: { user: AuthenticatedUser }) {
    return { id: r.user.id, roles: r.user.roles };
  }
  @UseStrategy('factory-key')
  @AllowAuthenticated()
  @Get('factory')
  factory(@Req() r: { user: AuthenticatedUser }) {
    return { id: r.user.id };
  }
  @UseStrategy('lifecycle')
  @AllowAuthenticated()
  @Get('lifecycle')
  lifecycle(@Req() r: { user: AuthenticatedUser }) {
    return { id: r.user.id };
  }
  @AllowAuthenticated()
  @Get('me')
  me(@Req() r: { user: AuthenticatedUser }) {
    return { id: r.user.id, roles: r.user.roles };
  }
}

const base = (extra: object = {}) => ({
  authentication: { globalGuard: true, jwt: { secret: SECRET }, ...extra },
  authorization: { enabled: false },
});
const appProviders = [AppSettings, AuditService, { provide: ACCOUNTS, useClass: InMemoryAccounts }];

describe('custom strategy dependency injection (P3)', () => {
  let t: TestApp | undefined;
  afterEach(async () => {
    await t?.close();
    t = undefined;
  });

  it('a class strategy registered in the application injects services, a config provider and a repository token', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({ strategies: [{ name: 'account-key', strategy: AccountKeyStrategy }] }),
        ),
      ],
      controllers: [Routes],
      providers: [...appProviders, AccountKeyStrategy],
    });
    const ok = await t.request('/account', { headers: { 'x-account-key': 'key-1' } });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ id: 'acct-1', roles: ['reader'] });
    expect((await t.request('/account', { headers: { 'x-account-key': 'bad' } })).status).toBe(401);
    expect((await t.request('/account')).status).toBe(401);
  });

  it('the strategy instance is the application container singleton, and the app services are shared', async () => {
    @Module({
      imports: [
        NeioreModule.forRoot(
          base({ strategies: [{ name: 'account-key', strategy: AccountKeyStrategy }] }),
        ),
      ],
      controllers: [Routes],
      providers: [...appProviders, AccountKeyStrategy],
    })
    class AppModule {}
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    try {
      const audit = app.get(AuditService);
      const server = app.getHttpServer();
      await app.listen(0, '127.0.0.1');
      const url = (await app.getUrl()).replace('[::1]', '127.0.0.1');
      const res = await fetch(`${url}/account`, { headers: { 'x-account-key': 'key-1' } });
      expect(res.status).toBe(200);
      expect(audit.seen).toEqual(['acct-1']); // the same AuditService instance the app uses
      expect(server).toBeDefined();
    } finally {
      await app.close();
    }
  });

  it('a class strategy that is not registered in any module is still built when its dependencies are visible', async () => {
    @Injectable()
    class Standalone extends NeiorePassportStrategy(
      HeaderKeyBase as unknown as Type<object>,
      'account-key',
    ) {
      constructor() {
        super();
      }
      authenticate(this: Standalone & Result) {
        this.success({ id: 'standalone' });
      }
    }
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(base({ strategies: [{ name: 'account-key', strategy: Standalone }] })),
      ],
      controllers: [Routes],
    });
    expect((await t.request('/account', { token: signHs() })).body).toMatchObject({
      id: 'standalone',
    });
  });

  it('a factory keeps working and receives the configured UserResolver', async () => {
    const seen: unknown[] = [];
    const resolver: UserResolver = { resolve: (i) => ({ ...i, id: `app-${i.id}` }) };
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            userResolver: resolver,
            strategies: [
              {
                name: 'factory-key',
                factory: ({ userResolver }: { userResolver?: UserResolver }) => {
                  seen.push(userResolver);
                  return {
                    name: 'factory-key',
                    authenticate(this: Result) {
                      finalizeIdentity({ id: 'f1' } as AuthenticatedUser, userResolver).then(
                        (u) => this.success(u),
                        (e) => this.error(e),
                      );
                    },
                  };
                },
              },
            ],
          }),
        ),
      ],
      controllers: [Routes],
    });
    expect(seen[0]).toBe(resolver);
    expect((await t.request('/factory', { token: signHs() })).body).toEqual({ id: 'app-f1' });
  });

  it('an instance keeps working', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            strategies: [
              {
                name: 'factory-key',
                strategy: {
                  authenticate(this: Result) {
                    this.success({ id: 'inst' });
                  },
                },
              },
            ],
          }),
        ),
      ],
      controllers: [Routes],
    });
    expect((await t.request('/factory', { token: signHs() })).body).toEqual({ id: 'inst' });
  });

  it('a UserResolver class injects application providers, for the JWT strategy', async () => {
    t = await bootApp({
      imports: [NeioreModule.forRoot(base({ userResolver: AccountResolver }))],
      controllers: [Routes],
      providers: [...appProviders, AccountResolver],
    });
    const known = await t.request('/me', { token: signHs({ sub: 'key-1' }) });
    expect(known.body).toEqual({ id: 'acct-1', roles: ['reader'] });
    // An identity the application does not know is refused.
    expect((await t.request('/me', { token: signHs({ sub: 'stranger' }) })).status).toBe(401);
  });

  it('a UserResolver class and a strategy class resolve through the same mechanism and see the same provider instance', async () => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({
            userResolver: AccountResolver,
            strategies: [{ name: 'account-key', strategy: AccountKeyStrategy }],
          }),
        ),
      ],
      controllers: [Routes],
      providers: [...appProviders, AccountResolver, AccountKeyStrategy],
    });
    expect((await t.request('/account', { headers: { 'x-account-key': 'key-1' } })).status).toBe(
      200,
    );
    expect((await t.request('/me', { token: signHs({ sub: 'key-1' }) })).status).toBe(200);
  });

  it('a missing dependency fails at startup with an actionable message naming the strategy', async () => {
    const boot = bootApp({
      imports: [
        NeioreModule.forRoot(
          base({ strategies: [{ name: 'needs-missing', strategy: NeedsMissingProvider }] }),
        ),
      ],
      controllers: [Routes],
    });
    await expect(boot).rejects.toThrow(/authentication strategy "needs-missing"/);
    await expect(
      bootApp({
        imports: [
          NeioreModule.forRoot(
            base({ strategies: [{ name: 'needs-missing', strategy: NeedsMissingProvider }] }),
          ),
        ],
      }),
    ).rejects.toThrow(/Register NeedsMissingProvider in the "providers"/);
  });

  it('a missing dependency of a UserResolver also fails at startup', async () => {
    @Injectable()
    class BrokenResolver implements UserResolver {
      constructor(@Inject('NOT_REGISTERED_ANYWHERE') _dep: unknown) {}
      resolve() {
        return null;
      }
    }
    await expect(
      bootApp({ imports: [NeioreModule.forRoot(base({ userResolver: BrokenResolver }))] }),
    ).rejects.toThrow(/BrokenResolver/);
  });

  it('a request-scoped strategy is refused with a clear message (strategies are application singletons)', async () => {
    await expect(
      bootApp({
        imports: [
          NeioreModule.forRoot(
            base({ strategies: [{ name: 'scoped', strategy: RequestScopedStrategy }] }),
          ),
        ],
        providers: [RequestScopedStrategy],
      }),
    ).rejects.toThrow(/request or transient scope/);
  });

  it('duplicate strategy names are rejected clearly', () => {
    expect(() =>
      NeioreModule.forRoot(
        base({
          strategies: [
            { name: 'dup', strategy: AccountKeyStrategy },
            { name: 'dup', strategy: AccountKeyStrategy },
          ],
        }),
      ),
    ).toThrow(/already used/);
  });

  it('lifecycle: the strategy provider is created once and its destroy hook runs once at shutdown', async () => {
    LifecycleStrategy.created = 0;
    LifecycleStrategy.destroyed = 0;
    t = await bootApp({
      imports: [
        NeioreModule.forRoot(
          base({ strategies: [{ name: 'lifecycle', strategy: LifecycleStrategy }] }),
        ),
      ],
      controllers: [Routes],
      providers: [AuditService, LifecycleStrategy],
    });
    expect((await t.request('/lifecycle', { token: signHs() })).status).toBe(200);
    expect((await t.request('/lifecycle', { token: signHs() })).status).toBe(200);
    expect(LifecycleStrategy.created).toBe(1);
    await t.close();
    t = undefined;
    expect(LifecycleStrategy.destroyed).toBe(1);
  });
});
