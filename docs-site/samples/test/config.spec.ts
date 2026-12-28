import { generateKeyPairSync } from 'crypto';
import request from 'supertest';
import { bearer, createApp } from './helpers';

describe('keys and async configuration', () => {
  it('boots with forRootAsync and protects routes', async () => {
    const { AppModule } = require('../src/async/app.module') as typeof import('../src/async/app.module');
    const app = await createApp(AppModule);
    await request(app.getHttpServer()).get('/anything').expect(404);
    await app.close();
  });

  it('boots with an RSA key pair and issues a token', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    process.env.JWT_PUBLIC_KEY = publicKey;
    process.env.JWT_PRIVATE_KEY = privateKey;
    const { Rs256Module } = require('../src/keys/rs256.module') as typeof import('../src/keys/rs256.module');
    const app = await createApp(Rs256Module);
    expect(await bearer(app, { sub: 'u1' })).toMatch(/^Bearer ey/);
    await app.close();
  });

  it('boots with a JWKS configuration', async () => {
    const { JwksModule } = require('../src/keys/jwks.module') as typeof import('../src/keys/jwks.module');
    const app = await createApp(JwksModule);
    await app.close();
  });
});
