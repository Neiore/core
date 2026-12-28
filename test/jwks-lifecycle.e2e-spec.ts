import { Controller, Get, Req } from '@nestjs/common';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { generateKeyPairSync, KeyObject } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { AllowAuthenticated, NeioreModule } from '../src';
import { bootApp, SECRET, TestApp } from './helpers';

/**
 * JWKS lifecycle against a local, fully deterministic server: no public network, no sleeps and no
 * reliance on real key expiry. The server counts requests so caching is observed, not assumed.
 */

const ISSUER = 'https://idp.test';
const AUDIENCE = 'api://neiore';

@Controller()
class MeController {
  @AllowAuthenticated() @Get('me') me(@Req() req: { user: { id: string } }) {
    return { id: req.user.id };
  }
}

const rsa = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
const ec = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = (k: KeyObject) => k.export({ type: 'pkcs8', format: 'pem' }).toString();
const jwk = (k: KeyObject, kid: string, extra: object = {}) => ({
  ...k.export({ format: 'jwk' }),
  kid,
  use: 'sig',
  ...extra,
});

type Mode =
  | { kind: 'ok' }
  | { kind: 'status'; code: number }
  | { kind: 'raw'; body: string }
  | { kind: 'hang' }
  | { kind: 'reset' };

class JwksServer {
  keys: object[] = [];
  mode: Mode = { kind: 'ok' };
  requests = 0;
  private readonly sockets = new Set<import('node:net').Socket>();
  private readonly server: Server;
  port = 0;

  constructor() {
    this.server = createServer((req, res) => {
      this.requests += 1;
      switch (this.mode.kind) {
        case 'hang':
          return; // never answer
        case 'reset':
          return void req.socket.destroy();
        case 'status':
          res.statusCode = this.mode.code;
          return void res.end('upstream failure at http://10.0.0.7:5432/secret');
        case 'raw':
          res.setHeader('content-type', 'application/json');
          return void res.end(this.mode.body);
        default:
          res.setHeader('content-type', 'application/json');
          return void res.end(JSON.stringify({ keys: this.keys }));
      }
    });
    this.server.on('connection', (s) => {
      this.sockets.add(s);
      s.on('close', () => this.sockets.delete(s));
    });
  }
  async start() {
    await new Promise<void>((r) => this.server.listen(0, '127.0.0.1', r));
    this.port = (this.server.address() as AddressInfo).port;
  }
  async stop() {
    for (const s of this.sockets) s.destroy();
    await new Promise((r) => this.server.close(r));
  }
  get uri() {
    return `http://127.0.0.1:${this.port}/jwks`;
  }
}

describe('JWKS lifecycle', () => {
  const idp = new JwksServer();
  let t: TestApp | undefined;

  beforeAll(() => idp.start());
  afterAll(() => idp.stop());
  beforeEach(() => {
    idp.keys = [];
    idp.mode = { kind: 'ok' };
    idp.requests = 0;
  });
  afterEach(async () => {
    await t?.close();
    t = undefined;
  });

  // A fresh application (and therefore a fresh key cache) per scenario keeps them order-independent.
  const boot = async (jwtExtra: Record<string, unknown> = {}, algorithm = 'RS256') => {
    t = await bootApp({
      imports: [
        NeioreModule.forRoot({
          authentication: {
            globalGuard: true,
            jwt: {
              algorithm: algorithm as never,
              jwksUri: idp.uri,
              issuer: ISSUER,
              audience: AUDIENCE,
              ...jwtExtra,
            },
          },
          authorization: { enabled: true, globalGuard: true },
        }),
      ],
      controllers: [MeController],
    });
    return t;
  };

  const sign = (
    privateKey: KeyObject,
    kid: string | undefined,
    algorithm: jwt.Algorithm = 'RS256',
    claims: object = {},
  ) =>
    jwt.sign({ sub: 'jwks-user', ...claims }, pem(privateKey), {
      algorithm,
      ...(kid ? { keyid: kid } : {}),
      issuer: ISSUER,
      audience: AUDIENCE,
      expiresIn: '5m',
    });

  describe('A. initial retrieval', () => {
    it('fetches the key by kid and authenticates the request', async () => {
      const a = rsa();
      idp.keys = [jwk(a.publicKey, 'key-a', { alg: 'RS256' })];
      const app = await boot();
      const res = await app.request('/me', { token: sign(a.privateKey, 'key-a') });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ id: 'jwks-user' });
      expect(idp.requests).toBe(1);
    });

    it('verifies ES256 keys published in the JWKS as well', async () => {
      const e = ec();
      idp.keys = [jwk(e.publicKey, 'ec-1', { alg: 'ES256' })];
      const app = await boot({}, 'ES256');
      const res = await app.request('/me', { token: sign(e.privateKey, 'ec-1', 'ES256') });
      expect(res.status).toBe(200);
    });
  });

  describe('B. key rotation and caching', () => {
    it('picks up a newly published key (new kid) and keeps honouring the cache for the old one', async () => {
      const a = rsa();
      const b = rsa();
      idp.keys = [jwk(a.publicKey, 'key-a', { alg: 'RS256' })];
      const app = await boot();

      expect((await app.request('/me', { token: sign(a.privateKey, 'key-a') })).status).toBe(200);
      expect((await app.request('/me', { token: sign(a.privateKey, 'key-a') })).status).toBe(200);
      expect(idp.requests).toBe(1); // normal caching: the second call did not hit the endpoint

      // The provider rotates: key B replaces key A on the endpoint.
      idp.keys = [jwk(b.publicKey, 'key-b', { alg: 'RS256' })];
      const rotated = await app.request('/me', { token: sign(b.privateKey, 'key-b') });
      expect(rotated.status).toBe(200); // unknown kid => one discovery request => key B
      expect(idp.requests).toBe(2);

      // Cache policy (10 minutes): key A, retired at the provider, is still cached here. This is the
      // documented rotation window; it is bounded by cacheMaxAge, not by this test's clock.
      expect((await app.request('/me', { token: sign(a.privateKey, 'key-a') })).status).toBe(200);
      expect(idp.requests).toBe(2);
    });

    it('never accepts key B material under key A kid (a kid is not a trust anchor)', async () => {
      const a = rsa();
      const b = rsa();
      idp.keys = [jwk(a.publicKey, 'key-a', { alg: 'RS256' })];
      const app = await boot();
      const forged = sign(b.privateKey, 'key-a');
      expect((await app.request('/me', { token: forged })).status).toBe(401);
    });
  });

  describe('C. unknown key identifier', () => {
    it('triggers discovery, then refuses the token', async () => {
      const a = rsa();
      const stranger = rsa();
      idp.keys = [jwk(a.publicKey, 'key-a', { alg: 'RS256' })];
      const app = await boot();
      const res = await app.request('/me', { token: sign(stranger.privateKey, 'nobody') });
      expect(res.status).toBe(401);
      expect(idp.requests).toBe(1); // discovery was attempted
    });

    it('refuses a token without kid when the set holds several keys', async () => {
      const a = rsa();
      const b = rsa();
      idp.keys = [
        jwk(a.publicKey, 'key-a', { alg: 'RS256' }),
        jwk(b.publicKey, 'key-b', { alg: 'RS256' }),
      ];
      const app = await boot();
      expect((await app.request('/me', { token: sign(a.privateKey, undefined) })).status).toBe(401);
    });
  });

  describe('D. retrieval failures never authenticate and never leak', () => {
    const SENSITIVE = [/127\.0\.0\.1/, /10\.0\.0\.7/, /5432/, /jwks/i, /ECONN/i, /secret/i];
    const expectOpaque401 = (res: { status: number; body: unknown; headers: Headers }) => {
      expect(res.status).toBe(401);
      const text = JSON.stringify(res.body) + JSON.stringify([...res.headers.entries()]);
      for (const pattern of SENSITIVE) expect(text).not.toMatch(pattern);
    };

    it('connection refused', async () => {
      const a = rsa();
      const dead = createServer();
      await new Promise<void>((r) => dead.listen(0, '127.0.0.1', r));
      const port = (dead.address() as AddressInfo).port;
      await new Promise((r) => dead.close(r)); // nothing listens on this port any more
      const app = await boot({ jwksUri: `http://127.0.0.1:${port}/jwks` });
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
    });

    it('name resolution failure (the reserved .invalid TLD never resolves)', async () => {
      const a = rsa();
      const app = await boot({ jwksUri: 'https://jwks.nonexistent.invalid/jwks' });
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
    });

    it('request timeout (bounded by jwt.jwksTimeoutMs)', async () => {
      const a = rsa();
      idp.keys = [jwk(a.publicKey, 'key-a', { alg: 'RS256' })];
      idp.mode = { kind: 'hang' };
      const app = await boot({ jwksTimeoutMs: 200 });
      const started = Date.now();
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
      expect(Date.now() - started).toBeLessThan(5000);
      expect(idp.requests).toBe(1);
    });

    it('connection reset while answering', async () => {
      const a = rsa();
      idp.mode = { kind: 'reset' };
      const app = await boot();
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
    });

    it.each([500, 404, 503])('HTTP %i from the endpoint', async (code) => {
      const a = rsa();
      idp.mode = { kind: 'status', code };
      const app = await boot();
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
    });

    it('invalid JSON', async () => {
      const a = rsa();
      idp.mode = { kind: 'raw', body: '{"keys": [ not json' };
      const app = await boot();
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
    });

    it.each([
      ['not an object', '"keys"'],
      ['keys is not an array', '{"keys": {"kid": "key-a"}}'],
      ['no keys member', '{}'],
      ['empty key set', '{"keys": []}'],
      ['entries are not objects', '{"keys": [1, "x", null]}'],
    ])('malformed structure: %s', async (_name, body) => {
      const a = rsa();
      idp.mode = { kind: 'raw', body };
      const app = await boot();
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
    });

    it('a key without key material', async () => {
      const a = rsa();
      idp.keys = [{ kty: 'RSA', kid: 'key-a', use: 'sig', alg: 'RS256' }];
      const app = await boot();
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
    });

    it('invalid key parameters (garbage modulus)', async () => {
      const a = rsa();
      idp.keys = [{ kty: 'RSA', kid: 'key-a', use: 'sig', alg: 'RS256', n: '!!!', e: 'AQAB' }];
      const app = await boot();
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
    });

    it('unsupported key type (oct)', async () => {
      const a = rsa();
      idp.keys = [{ kty: 'oct', kid: 'key-a', use: 'sig', alg: 'RS256', k: 'c2VjcmV0' }];
      const app = await boot();
      expectOpaque401(await app.request('/me', { token: sign(a.privateKey, 'key-a') }));
    });

    it('a different, valid public key published under the kid (signature cannot match)', async () => {
      const real = rsa();
      const other = rsa();
      idp.keys = [jwk(other.publicKey, 'key-a', { alg: 'RS256' })];
      const app = await boot();
      expectOpaque401(await app.request('/me', { token: sign(real.privateKey, 'key-a') }));
    });

    it('recovers when the endpoint comes back (failures are not cached as permanent)', async () => {
      const a = rsa();
      idp.keys = [jwk(a.publicKey, 'key-a', { alg: 'RS256' })];
      idp.mode = { kind: 'status', code: 500 };
      const app = await boot();
      const token = sign(a.privateKey, 'key-a');
      expect((await app.request('/me', { token })).status).toBe(401);
      idp.mode = { kind: 'ok' };
      expect((await app.request('/me', { token })).status).toBe(200);
    });
  });

  describe('E. security behaviour', () => {
    it('keeps the algorithm pinned: an HS256 token signed with the published public key is refused', async () => {
      const a = rsa();
      idp.keys = [jwk(a.publicKey, 'key-a', { alg: 'RS256' })];
      const app = await boot();
      const publicPem = a.publicKey.export({ type: 'spki', format: 'pem' }).toString();
      const confused = jwt.sign({ sub: 'attacker' }, publicPem, {
        algorithm: 'HS256',
        keyid: 'key-a',
        issuer: ISSUER,
        audience: AUDIENCE,
        expiresIn: '5m',
      });
      expect((await app.request('/me', { token: confused })).status).toBe(401);
    });

    it('refuses alg=none and a token signed with a different asymmetric algorithm than configured', async () => {
      const a = rsa();
      idp.keys = [jwk(a.publicKey, 'key-a', { alg: 'RS256' })];
      const app = await boot();
      const header = Buffer.from(
        JSON.stringify({ alg: 'none', typ: 'JWT', kid: 'key-a' }),
      ).toString('base64url');
      const body = Buffer.from(
        JSON.stringify({
          sub: 'x',
          iss: ISSUER,
          aud: AUDIENCE,
          exp: Math.floor(Date.now() / 1000) + 300,
        }),
      ).toString('base64url');
      expect((await app.request('/me', { token: `${header}.${body}.` })).status).toBe(401);
      expect(
        (await app.request('/me', { token: sign(a.privateKey, 'key-a', 'PS256') })).status,
      ).toBe(401);
    });

    it('never falls back to another key source when the JWKS is unavailable', async () => {
      // The configuration also carries an HMAC secret; an attacker who knows it must still be refused.
      const a = rsa();
      idp.mode = { kind: 'status', code: 500 };
      const app = await boot({ secret: SECRET });
      const viaSecret = jwt.sign({ sub: 'attacker' }, SECRET, {
        algorithm: 'HS256',
        issuer: ISSUER,
        audience: AUDIENCE,
        expiresIn: '5m',
      });
      expect((await app.request('/me', { token: viaSecret })).status).toBe(401);
      expect((await app.request('/me', { token: sign(a.privateKey, 'key-a') })).status).toBe(401);
    });

    it('answers a request without any token with 401 and no JWKS lookup', async () => {
      const app = await boot();
      expect((await app.request('/me')).status).toBe(401);
      expect(idp.requests).toBe(0);
    });

    it('applies the rate limit to key discovery: a flood of unknown kids cannot hammer the endpoint', async () => {
      const a = rsa();
      const stranger = rsa();
      idp.keys = [jwk(a.publicKey, 'key-a', { alg: 'RS256' })];
      const app = await boot();
      for (let i = 0; i < 25; i += 1) {
        const res = await app.request('/me', { token: sign(stranger.privateKey, `unknown-${i}`) });
        expect(res.status).toBe(401);
      }
      expect(idp.requests).toBeLessThanOrEqual(10);
    });
  });
});
