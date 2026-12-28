import { createHmac } from 'crypto';
import { JwtStrategy } from './authentication/strategies/jwt/jwt.strategy';

/**
 * Supplementary RFC 8725 checks: not-before, malformed identity claims, header/algorithm
 * mismatches and key-id handling with a static secret. The real passport-jwt strategy runs
 * the signature check before validate().
 */
const SECRET = 'k3y-s3cr3t-'.repeat(4);
const now = () => Math.floor(Date.now() / 1000);
type Outcome = 'success' | 'fail' | 'error';

function run(strategy: JwtStrategy, token: string): Promise<Outcome> {
  return new Promise((resolve) => {
    const s = strategy as unknown as Record<string, unknown> & { authenticate(req: unknown): void };
    s.success = () => resolve('success');
    s.fail = () => resolve('fail');
    s.error = () => resolve('error');
    s.authenticate({ headers: { authorization: `Bearer ${token}` } });
  });
}

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (
  claims: Record<string, unknown>,
  header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' },
  hmac: 'sha256' | 'sha384' | 'sha512' = 'sha256',
  key = SECRET,
) => {
  const head = `${b64(header)}.${b64(claims)}`;
  return `${head}.${createHmac(hmac, key).update(head).digest('base64url')}`;
};
const strategy = (extra: object = {}) =>
  new JwtStrategy({ secret: SECRET, issuer: 'iss', audience: 'aud', ...extra });
const ok = { sub: 'u1', iss: 'iss', aud: 'aud', exp: now() + 300 };

describe('JWT claims hardening', () => {
  it('control: a well-formed token is accepted', async () => {
    expect(await run(strategy(), sign(ok))).toBe('success');
  });

  it('rejects a token that is not yet valid (nbf in the future)', async () => {
    expect(await run(strategy(), sign({ ...ok, nbf: now() + 600 }))).not.toBe('success');
  });

  it('accepts nbf within the clock tolerance and refuses it beyond', async () => {
    const tolerant = strategy({ clockTolerance: 30 });
    expect(await run(tolerant, sign({ ...ok, nbf: now() + 10 }))).toBe('success');
    expect(await run(tolerant, sign({ ...ok, nbf: now() + 120 }))).not.toBe('success');
  });

  it.each([
    ['numeric', 12345],
    ['object', { a: 1 }],
    ['array', ['u1']],
    ['empty string', ''],
    ['null', null],
    ['boolean', true],
  ])('rejects a %s subject', async (_n, sub) => {
    expect(await run(strategy(), sign({ ...ok, sub }))).not.toBe('success');
  });

  it('rejects a token without a subject', async () => {
    const { sub: _sub, ...rest } = ok;
    expect(await run(strategy(), sign(rest))).not.toBe('success');
  });

  it.each([
    ['numeric', 5],
    ['array', ['iss', 'other']],
    ['missing', undefined],
  ])('rejects a %s issuer when a string issuer is configured', async (_n, iss) => {
    expect(await run(strategy(), sign({ ...ok, iss }))).not.toBe('success');
  });

  it('a claim named "id" cannot take over the identity', async () => {
    const outcome = await new Promise<Record<string, unknown>>((resolve) => {
      const s = strategy() as unknown as Record<string, unknown> & {
        authenticate(r: unknown): void;
      };
      s.success = (u: Record<string, unknown>) => resolve(u);
      s.fail = () => resolve({});
      s.error = () => resolve({});
      s.authenticate({ headers: { authorization: `Bearer ${sign({ ...ok, id: 'admin' })}` } });
    });
    expect(outcome.id).toBe('u1');
  });

  it.each([
    ['HS384 header and signature', { alg: 'HS384', typ: 'JWT' }, 'sha384' as const],
    ['HS512 header and signature', { alg: 'HS512', typ: 'JWT' }, 'sha512' as const],
  ])('refuses %s when HS256 is configured', async (_n, header, hmac) => {
    expect(await run(strategy(), sign(ok, header, hmac))).not.toBe('success');
  });

  it('refuses an HS256 header whose signature was made with SHA-512', async () => {
    expect(await run(strategy(), sign(ok, { alg: 'HS256', typ: 'JWT' }, 'sha512'))).not.toBe(
      'success',
    );
  });

  it.each([
    ['none', { alg: 'none', typ: 'JWT' }],
    ['None', { alg: 'None', typ: 'JWT' }],
    ['empty alg', { alg: '', typ: 'JWT' }],
    ['missing alg', { typ: 'JWT' }],
    ['lower-case hs256', { alg: 'hs256', typ: 'JWT' }],
  ])('refuses the algorithm header: %s', async (_n, header) => {
    expect(await run(strategy(), sign(ok, header))).not.toBe('success');
  });

  it('refuses embedded-key and key-URL header tricks (jwk, jku, x5u) with a static secret', async () => {
    const header = {
      alg: 'HS256',
      typ: 'JWT',
      jku: 'https://attacker.invalid/keys',
      jwk: { kty: 'oct', k: 'AAAA' },
    };
    // The static secret is the only trust anchor: the headers are ignored, the signature is checked against it.
    expect(
      await run(strategy(), sign(ok, header, 'sha256', 'attacker-chosen-secret-attacker-chosen')),
    ).not.toBe('success');
    expect(await run(strategy(), sign(ok, header))).toBe('success');
  });

  it('a kid header does not select another key when a static secret is configured', async () => {
    const header = { alg: 'HS256', typ: 'JWT', kid: '../../etc/passwd' };
    expect(
      await run(strategy(), sign(ok, header, 'sha256', 'some-other-secret-some-other-secret')),
    ).not.toBe('success');
  });

  it.each(['', 'a.b', 'a.b.c.d', 'not-a-token', '....'])(
    'malformed token %p never authenticates',
    async (t) => {
      expect(await run(strategy(), t)).not.toBe('success');
    },
  );

  it('refuses a token carrying token_use=refresh as an access token', async () => {
    expect(await run(strategy(), sign({ ...ok, token_use: 'refresh' }))).not.toBe('success');
  });
});
