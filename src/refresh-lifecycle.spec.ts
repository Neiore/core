import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { NeioreAuthService } from './auth/auth.service';
import { validateConfig } from './config/configuration';
import { RefreshTokenStore } from './common/types/auth.types';

/**
 * Refresh-token lifecycle: issuance, rotation, reuse detection, revocation, store failures,
 * stateless mode and isolation between subjects/families. Complements auth.service.spec.ts and
 * refresh-hardening.spec.ts (it does not repeat what they already prove).
 */

const SECRET = 'k3y-s3cr3t-'.repeat(4);
const REFRESH = 'r3fr3sh-s3cr3t-'.repeat(3);
const tick = () => new Promise<void>((r) => setImmediate(r));

interface Record_ {
  sub: string;
  fid?: string;
  exp: number;
}

/** Deterministic, atomic in-memory store with per-method failure injection. */
class MemoryStore implements RefreshTokenStore {
  live = new Map<string, Record_>();
  stored: Array<{ id: string; sub: string; exp: number; fid?: string }> = [];
  failing = new Set<'store' | 'consume' | 'revoke' | 'revokeFamily'>();

  private maybeFail(method: 'store' | 'consume' | 'revoke' | 'revokeFamily') {
    if (this.failing.has(method)) {
      throw new Error(`connect ECONNREFUSED 10.1.2.3:5432 (${method}: password=hunter2)`);
    }
  }
  async store(id: string, sub: string, exp: number, fid?: string) {
    await tick();
    this.maybeFail('store');
    this.live.set(id, { sub, fid, exp });
    this.stored.push({ id, sub, exp, fid });
  }
  async consume(id: string, sub: string) {
    await tick();
    this.maybeFail('consume');
    const rec = this.live.get(id);
    if (!rec || rec.sub !== sub) return false;
    this.live.delete(id);
    return true;
  }
  async revoke(id: string, sub: string) {
    this.maybeFail('revoke');
    const rec = this.live.get(id);
    if (rec && rec.sub === sub) this.live.delete(id);
  }
  async revokeFamily(fid: string, sub: string) {
    this.maybeFail('revokeFamily');
    for (const [id, v] of this.live) if (v.fid === fid && v.sub === sub) this.live.delete(id);
  }
}

const service = (store?: RefreshTokenStore, refresh: object = {}) =>
  new NeioreAuthService(
    validateConfig({
      authentication: {
        jwt: {
          secret: SECRET,
          issuer: 'https://issuer.test',
          audience: 'api://neiore',
          expiresIn: '10m',
          refreshToken: { secret: REFRESH, expiresIn: '1h', absoluteExpiresIn: '1d', ...refresh },
        },
        refreshTokenStore: store,
      },
    }),
  );

const claimsOf = (token: string) => jwt.decode(token) as jwt.JwtPayload;
const rejectsWith = async (p: Promise<unknown>, type: new (...a: never[]) => Error) => {
  const error = await p.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(type);
  return error as Error;
};

describe('A. initial issuance', () => {
  it('issues an access and a refresh token with the documented claims, and registers the refresh token', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const { accessToken, refreshToken } = await auth.generateTokens({ sub: 'u1', roles: ['user'] });

    const access = claimsOf(accessToken);
    expect(access).toMatchObject({
      sub: 'u1',
      iss: 'https://issuer.test',
      aud: 'api://neiore',
      roles: ['user'],
    });
    expect(access.exp! - access.iat!).toBe(600);
    expect(access.token_use).toBeUndefined();

    const refresh = claimsOf(refreshToken!);
    expect(refresh).toMatchObject({ sub: 'u1', token_use: 'refresh', iss: 'https://issuer.test' });
    expect(typeof refresh.jti).toBe('string');
    expect(typeof refresh.fid).toBe('string');
    expect(refresh.exp! - refresh.iat!).toBe(3600);

    expect(store.stored).toEqual([
      { id: refresh.jti, sub: 'u1', exp: refresh.exp, fid: refresh.fid },
    ]);
    expect(refresh.session_exp! - refresh.iat!).toBe(86_400);
  });

  it('starts a new family for every login', async () => {
    const auth = service(new MemoryStore());
    const one = claimsOf((await auth.generateTokens({ sub: 'u1' })).refreshToken!);
    const two = claimsOf((await auth.generateTokens({ sub: 'u1' })).refreshToken!);
    expect(one.fid).not.toBe(two.fid);
    expect(one.jti).not.toBe(two.jti);
  });
});

describe('B. normal rotation', () => {
  it('consumes the old token, issues a replacement in the same family and keeps the session end', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const first = await auth.generateTokens({ sub: 'u1' });
    const c1 = claimsOf(first.refreshToken!);

    const second = await auth.refreshTokens(first.refreshToken!);
    const c2 = claimsOf(second.refreshToken!);
    expect(c2.fid).toBe(c1.fid);
    expect(c2.jti).not.toBe(c1.jti);
    expect(c2.session_exp).toBe(c1.session_exp);
    expect(store.live.has(c1.jti!)).toBe(false); // consumed
    expect(store.live.has(c2.jti!)).toBe(true);

    const third = await auth.refreshTokens(second.refreshToken!);
    const c3 = claimsOf(third.refreshToken!);
    expect(c3.fid).toBe(c1.fid);
    expect(c3.session_exp).toBe(c1.session_exp); // repeated rotation never extends the session
    expect(c3.exp!).toBeLessThanOrEqual(c1.session_exp!);
  });
});

describe('C. reuse detection', () => {
  it('rejects the second use of a token, revokes the family and kills every token issued from it', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const a = await auth.generateTokens({ sub: 'u1' });
    const b = await auth.refreshTokens(a.refreshToken!); // legitimate rotation

    await rejectsWith(auth.refreshTokens(a.refreshToken!), UnauthorizedException); // replay of A (theft)

    // The family is gone: B, the legitimate successor, no longer works either.
    expect(store.live.size).toBe(0);
    await rejectsWith(auth.refreshTokens(b.refreshToken!), UnauthorizedException);
  });

  it('still rejects the replay when revokeFamily itself fails (fail closed)', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const a = await auth.generateTokens({ sub: 'u1' });
    await auth.refreshTokens(a.refreshToken!);
    store.failing.add('revokeFamily');
    const error = await rejectsWith(auth.refreshTokens(a.refreshToken!), UnauthorizedException);
    expect(error.message).not.toMatch(/hunter2|ECONNREFUSED|5432/);
  });
});

describe('E. explicit revocation', () => {
  it('a revoked token cannot be refreshed', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const { refreshToken } = await auth.generateTokens({ sub: 'u1' });
    await auth.revokeRefreshToken(refreshToken!);
    await rejectsWith(auth.refreshTokens(refreshToken!), UnauthorizedException);
    expect(store.live.size).toBe(0);
  });

  it('revoking is refused without a store and for tokens that are not refresh tokens', async () => {
    const auth = service(undefined);
    const { accessToken, refreshToken } = await auth.generateTokens({ sub: 'u1' });
    await expect(auth.revokeRefreshToken(refreshToken!)).rejects.toThrow(/refreshTokenStore/);
    await rejectsWith(
      service(new MemoryStore()).revokeRefreshToken(accessToken),
      UnauthorizedException,
    );
  });

  it('revoking a family (store level) invalidates every token of it', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const a = await auth.generateTokens({ sub: 'u1' });
    const b = await auth.refreshTokens(a.refreshToken!);
    const fid = claimsOf(b.refreshToken!).fid!;
    await store.revokeFamily(fid, 'u1');
    await rejectsWith(auth.refreshTokens(b.refreshToken!), UnauthorizedException);
  });
});

describe('F. store failures fail closed and stay opaque', () => {
  const OPAQUE = /hunter2|ECONNREFUSED|10\.1\.2\.3|5432|password/;

  it('store() failing while issuing: no token pair and no store details', async () => {
    const store = new MemoryStore();
    store.failing.add('store');
    const error = await rejectsWith(
      service(store).generateTokens({ sub: 'u1' }),
      ServiceUnavailableException,
    );
    expect(error.message).not.toMatch(OPAQUE);
  });

  it('store() failing while rotating: the caller keeps their token and gets nothing new', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const first = await auth.generateTokens({ sub: 'u1' });
    const before = new Set(store.live.keys());
    store.failing.add('store');
    const error = await rejectsWith(
      auth.refreshTokens(first.refreshToken!),
      ServiceUnavailableException,
    );
    expect(error.message).not.toMatch(OPAQUE);
    store.failing.clear();
    expect(new Set(store.live.keys())).toEqual(before); // old token still live, nothing leaked in
    await expect(auth.refreshTokens(first.refreshToken!)).resolves.toBeDefined(); // can retry
  });

  it('consume() failing: no replacement token is returned', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const first = await auth.generateTokens({ sub: 'u1' });
    store.failing.add('consume');
    const error = await rejectsWith(
      auth.refreshTokens(first.refreshToken!),
      ServiceUnavailableException,
    );
    expect(error.message).not.toMatch(OPAQUE);
  });

  it('revoke() failing: revocation is reported as failed, never as done', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const { refreshToken } = await auth.generateTokens({ sub: 'u1' });
    store.failing.add('revoke');
    const error = await rejectsWith(
      auth.revokeRefreshToken(refreshToken!),
      ServiceUnavailableException,
    );
    expect(error.message).not.toMatch(OPAQUE);
  });

  it('revokeFamily() failing during reuse handling does not turn the replay into a success', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const first = await auth.generateTokens({ sub: 'u1' });
    await auth.refreshTokens(first.refreshToken!);
    store.failing.add('revokeFamily');
    await rejectsWith(auth.refreshTokens(first.refreshToken!), UnauthorizedException);
  });

  it('an unavailable store (every method failing) never yields a token', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const first = await auth.generateTokens({ sub: 'u1' });
    store.failing = new Set(['store', 'consume', 'revoke', 'revokeFamily']);
    await rejectsWith(auth.refreshTokens(first.refreshToken!), ServiceUnavailableException);
    await rejectsWith(auth.generateTokens({ sub: 'u1' }), ServiceUnavailableException);
  });

  const partials: Array<[string, Partial<RefreshTokenStore>]> = [
    ['store', { consume: async () => true, revoke: async () => undefined }],
    ['consume', { store: async () => undefined, revoke: async () => undefined }],
    ['revoke', { store: async () => undefined, consume: async () => true }],
  ];
  it.each(partials)('configuration rejects a store without %s()', (_missing, partial) => {
    expect(() =>
      validateConfig({
        authentication: {
          jwt: { secret: SECRET, refreshToken: { secret: REFRESH } },
          refreshTokenStore: partial as unknown as RefreshTokenStore,
        },
      }),
    ).toThrow(/store\(\), consume\(\), and revoke\(\)/);
  });
});

describe('G. stateless mode', () => {
  it('is identifiable and makes no single-use claim: a refresh token can be replayed', async () => {
    const auth = service(undefined);
    expect(auth.refreshRotationMode).toBe('stateless');
    const first = await auth.generateTokens({ sub: 'u1' });
    await expect(auth.refreshTokens(first.refreshToken!)).resolves.toBeDefined();
    await expect(auth.refreshTokens(first.refreshToken!)).resolves.toBeDefined(); // documented limitation
  });

  it('still honours the absolute session lifetime without a store', async () => {
    const auth = service(undefined);
    const first = await auth.generateTokens({ sub: 'u1' });
    const second = await auth.refreshTokens(first.refreshToken!);
    expect(claimsOf(second.refreshToken!).session_exp).toBe(
      claimsOf(first.refreshToken!).session_exp,
    );
  });
});

describe('H. subject and family isolation', () => {
  it("one subject cannot consume or revoke another subject's tokens", async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const alice = await auth.generateTokens({ sub: 'alice' });
    const aliceId = claimsOf(alice.refreshToken!).jti!;
    const aliceFamily = claimsOf(alice.refreshToken!).fid!;

    expect(await store.consume(aliceId, 'mallory')).toBe(false);
    await store.revoke(aliceId, 'mallory');
    await store.revokeFamily(aliceFamily, 'mallory');
    expect(store.live.has(aliceId)).toBe(true); // untouched

    // Mallory's own token cannot be rewritten to speak for Alice.
    const mallory = await auth.generateTokens({ sub: 'mallory' });
    await rejectsWith(
      auth.refreshTokens(mallory.refreshToken!, (c) => ({ ...c, sub: 'alice' })),
      UnauthorizedException,
    );
    expect(store.live.has(aliceId)).toBe(true);
  });

  it('reuse in one family leaves other families of the same subject alone', async () => {
    const store = new MemoryStore();
    const auth = service(store);
    const phone = await auth.generateTokens({ sub: 'u1' });
    const laptop = await auth.generateTokens({ sub: 'u1' });
    await auth.refreshTokens(phone.refreshToken!);
    await rejectsWith(auth.refreshTokens(phone.refreshToken!), UnauthorizedException); // theft on the phone family
    await expect(auth.refreshTokens(laptop.refreshToken!)).resolves.toBeDefined(); // laptop session survives
  });

  it('a refresh token signed for another issuer, with another secret, or as an access token is refused', async () => {
    const auth = service(new MemoryStore());
    const { accessToken, refreshToken } = await auth.generateTokens({ sub: 'u1' });
    await rejectsWith(auth.refreshTokens(accessToken), UnauthorizedException);
    const foreign = jwt.sign({ ...claimsOf(refreshToken!) }, 'another-secret-'.repeat(4), {
      algorithm: 'HS256',
    });
    await rejectsWith(auth.refreshTokens(foreign), UnauthorizedException);
    const otherIssuer = service(new MemoryStore());
    const wrong = jwt.sign(
      { sub: 'u1', token_use: 'refresh', jti: 'x', iss: 'https://evil.test', aud: 'api://neiore' },
      REFRESH,
      { expiresIn: '1h' },
    );
    await rejectsWith(otherIssuer.refreshTokens(wrong), UnauthorizedException);
  });
});
