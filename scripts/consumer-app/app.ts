/**
 * A real consumer of the INSTALLED @neiore/core tarball (no workspace links, no path aliases, no
 * repository imports). It is compiled and run by scripts/consumer-check.mjs in a clean directory.
 */
import 'reflect-metadata';
import {
  Controller,
  ExecutionContext,
  Get,
  Inject,
  Injectable,
  Module,
  Req,
  Param,
  UseGuards,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  NeioreAuthGuard,
  NeioreModule,
  AuthorizationGuard,
  NeioreAuthService,
  Authorize,
  AllowAuthenticated,
  CurrentUser,
  Permissions,
  Public,
  RefreshTokenStore,
  ResourceLoader,
  ResourceLoadContext,
  Roles,
  UseStrategy,
  UserResolver,
  AuthenticatedUser,
} from '@neiore/core';
import { Resource } from '@neiore/core';
import { NeiorePassportStrategy, finalizeIdentity } from '@neiore/core/extension';

const SECRET = 'consumer-k3y-s3cr3t-'.repeat(3);
const REFRESH = 'consumer-r3fr3sh-'.repeat(4);

/** In-memory refresh-token store (demonstration only, as the documentation says). */
class MemoryStore implements RefreshTokenStore {
  private readonly live = new Map<string, { sub: string; fid?: string }>();
  store(id: string, sub: string, _exp: number, fid?: string) {
    this.live.set(id, { sub, fid });
  }
  consume(id: string, sub: string) {
    const rec = this.live.get(id);
    if (!rec || rec.sub !== sub) return false;
    this.live.delete(id);
    return true;
  }
  revoke(id: string, sub: string) {
    if (this.live.get(id)?.sub === sub) this.live.delete(id);
  }
  revokeFamily(fid: string, sub: string) {
    for (const [id, v] of this.live) if (v.fid === fid && v.sub === sub) this.live.delete(id);
  }
}

@Injectable()
class Directory {
  find(id: string) {
    return id === 'blocked' ? null : { appId: `app-${id}` };
  }
}

@Injectable()
class AppUserResolver implements UserResolver {
  constructor(@Inject(Directory) private readonly directory: Directory) {}
  resolve(identity: AuthenticatedUser) {
    const row = this.directory.find(identity.id);
    return row ? { ...identity, appUserId: row.appId } : null;
  }
}

const docs: Record<string, Record<string, unknown>> = {
  a1: { id: 'a1', ownerId: 'u1' },
  g1: { id: 'g1', ownerId: 'someone-else' },
};
@Injectable()
class DocLoader implements ResourceLoader {
  load(id: unknown, _ctx: ExecutionContext, _trusted?: ResourceLoadContext) {
    return docs[String(id)];
  }
}

/** A class-based strategy: Nest builds it from the application container, so it injects services. */
@Injectable()
class DirectoryKeyStrategy {
  name = 'dir-key';
  constructor(@Inject(Directory) private readonly directory: Directory) {}
  authenticate(this: any, req: { headers: Record<string, string> }) {
    const row = this.directory.find(req.headers['x-dir-key'] ?? 'blocked');
    if (!row) return this.fail('unknown key', 401);
    this.success({ id: row.appId, provider: 'dir-key' });
  }
}

class KeyBase {
  name = 'api-key';
  authenticate(this: any, req: { headers: Record<string, string> }) {
    if (req.headers['x-api-key'] !== 'k-1') return this.fail('bad key', 401);
    finalizeIdentity({
      id: 'service-1',
      provider: 'api-key',
    } as AuthenticatedUser).then(
      (u) => this.success(u),
      (e) => this.error(e),
    );
  }
}
class ApiKeyStrategy extends NeiorePassportStrategy(KeyBase as any, 'api-key') {}

@Controller()
class Routes {
  @Public() @Get('public') pub() {
    return { ok: true };
  }
  @AllowAuthenticated() @Get('me') me(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }
  @Roles('admin') @Get('admin') admin() {
    return { admin: true };
  }
  @Permissions('reports:read') @Get('reports') reports() {
    return { reports: true };
  }
  @Authorize({ condition: { ownerId: '$user.id' } })
  @Resource({ source: 'params', property: 'id', loader: DocLoader })
  @Get('docs/:id')
  doc(@Param('id') id: string) {
    return { id };
  }
  @UseStrategy('api-key') @AllowAuthenticated() @Get('machine') machine(
    @Req() r: { user: AuthenticatedUser },
  ) {
    return { id: r.user.id };
  }
  @UseStrategy('dir-key') @AllowAuthenticated() @Get('dir') dir(
    @Req() r: { user: AuthenticatedUser },
  ) {
    return { id: r.user.id };
  }
  @UseGuards(NeioreAuthGuard, AuthorizationGuard) @Roles('admin') @Get('per-route') perRoute() {
    return { perRoute: true };
  }
}

const authConfig = (store: RefreshTokenStore) => ({
  authentication: {
    globalGuard: true,
    jwt: {
      secret: SECRET,
      issuer: 'https://consumer.test',
      audience: 'api://consumer',
      refreshToken: { secret: REFRESH },
    },
    userResolver: AppUserResolver,
    refreshTokenStore: store,
    strategies: [
      { name: 'api-key', strategy: new ApiKeyStrategy() },
      { name: 'dir-key', strategy: DirectoryKeyStrategy },
    ],
  },
  authorization: {
    enabled: true,
    globalGuard: true,
  },
});

export type Mode = 'forRoot' | 'forRootAsync';

export function buildModule(mode: Mode, store: RefreshTokenStore) {
  const auth =
    mode === 'forRoot'
      ? NeioreModule.forRoot(authConfig(store) as never)
      : NeioreModule.forRootAsync({ useFactory: () => authConfig(store) as never });
  @Module({
    imports: [auth],
    controllers: [Routes],
    providers: [Directory, AppUserResolver, DocLoader, DirectoryKeyStrategy],
  })
  class AppModule {}
  return AppModule;
}

const check = (cond: unknown, message: string) => {
  if (!cond) throw new Error(`CHECK FAILED: ${message}`);
};

export async function runScenario(mode: Mode): Promise<string[]> {
  const passed: string[] = [];
  const ok = (name: string) => passed.push(`${mode}: ${name}`);
  const store = new MemoryStore();
  const app = await NestFactory.create(buildModule(mode, store), { logger: false });
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  const get = async (
    path: string,
    init: { token?: string; headers?: Record<string, string> } = {},
  ) => {
    const headers: Record<string, string> = { ...(init.headers ?? {}) };
    if (init.token) headers.authorization = `Bearer ${init.token}`;
    const res = await fetch(base + path, { headers });
    const text = await res.text();
    let body: any = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* plain */
    }
    return { status: res.status, body };
  };

  try {
    const auth = app.get(NeioreAuthService);
    const tokens = await auth.generateTokens({
      sub: 'u1',
      roles: ['admin'],
      permissions: ['reports:read'],
    });
    const plain = await auth.generateTokens({ sub: 'u2', roles: ['user'] });
    const blocked = await auth.generateTokens({
      sub: 'blocked',
      roles: ['admin'],
    });

    check((await get('/public')).status === 200, 'public route open');
    ok('public route');
    check((await get('/me')).status === 401, 'no token => 401');
    ok('401 without token');
    const me = await get('/me', { token: tokens.accessToken });
    check(
      me.status === 200 && me.body.appUserId === 'app-u1',
      'authenticated + UserResolver DI mapping',
    );
    ok('JWT authentication and UserResolver injection');
    check(
      (await get('/me', { token: blocked.accessToken })).status === 401,
      'resolver null => 401',
    );
    ok('resolver rejection => 401');
    check((await get('/admin', { token: tokens.accessToken })).status === 200, 'admin role');
    ok('role authorization');
    check(
      (await get('/admin', { token: plain.accessToken })).status === 403,
      'missing role => 403',
    );
    ok('403 for missing role');
    check((await get('/reports', { token: tokens.accessToken })).status === 200, 'permission');
    ok('permission authorization');
    check(
      (await get('/reports', { token: plain.accessToken })).status === 403,
      'missing permission => 403',
    );
    ok('403 for missing permission');
    check(
      (await get('/per-route', { token: tokens.accessToken })).status === 200,
      'per-route guards',
    );
    ok('explicit guards');
    check((await get('/docs/a1', { token: tokens.accessToken })).status === 200, 'own resource');
    ok('resource loading and ownership condition');
    check(
      (await get('/docs/g1', { token: tokens.accessToken })).status === 403,
      'foreign resource',
    );
    ok("someone else's resource => 403");
    check((await get('/docs/none', { token: tokens.accessToken })).status === 404, 'missing');
    ok('missing required resource => 404');
    check(
      (await get('/dir', { headers: { 'x-dir-key': 'k9' } })).body.id === 'app-k9',
      'class strategy with injected service',
    );
    ok('class-based strategy injects an application service');
    check(
      (await get('/machine', { headers: { 'x-api-key': 'k-1' } })).body.id === 'service-1',
      'custom strategy',
    );
    ok('custom Passport strategy via /extension');
    check(
      (await get('/machine', { headers: { 'x-api-key': 'nope' } })).status === 401,
      'custom strategy rejects',
    );
    ok('custom strategy rejection');
    check(
      (await get('/machine', { token: tokens.accessToken })).status === 401,
      'strategy isolation',
    );
    ok('@UseStrategy selects one strategy');

    const rotated = await auth.refreshTokens(tokens.refreshToken!);
    check(
      rotated.accessToken && rotated.refreshToken && rotated.refreshToken !== tokens.refreshToken,
      'rotation',
    );
    ok('refresh rotation');
    let replayRejected = false;
    try {
      await auth.refreshTokens(tokens.refreshToken!);
    } catch {
      replayRejected = true;
    }
    check(replayRejected, 'reuse rejected');
    ok('refresh reuse detection');
    let familyDead = false;
    try {
      await auth.refreshTokens(rotated.refreshToken!);
    } catch {
      familyDead = true;
    }
    check(familyDead, 'family revoked');
    ok('token family revoked after reuse');
    const fresh = await auth.generateTokens({ sub: 'u1' });
    await auth.revokeRefreshToken(fresh.refreshToken!);
    let revoked = false;
    try {
      await auth.refreshTokens(fresh.refreshToken!);
    } catch {
      revoked = true;
    }
    check(revoked, 'revocation');
    ok('explicit revocation');
  } finally {
    await app.close();
  }
  let stopped = false;
  try {
    await fetch(base + '/public');
  } catch {
    stopped = true;
  }
  check(stopped, 'server stopped after close');
  ok('application shutdown');
  return passed;
}
