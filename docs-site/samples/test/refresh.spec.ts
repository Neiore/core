import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './helpers';

import { AppModule } from '../src/refresh/app.module';

describe('refresh tokens', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp(AppModule);
  });
  afterAll(() => app.close());
  const post = (path: string, body: object) => request(app.getHttpServer()).post(path).send(body);
  const issue = async () => (await post('/auth/token', { clientKey: 'demo-key' })).body;

  it('rotates once and revokes the family on reuse', async () => {
    const first = await issue();
    const second = await post('/auth/refresh', { refreshToken: first.refreshToken }).expect(201);
    await post('/auth/refresh', { refreshToken: first.refreshToken }).expect(401);
    await post('/auth/refresh', { refreshToken: second.body.refreshToken }).expect(401);
  });

  it('revokes', async () => {
    const { refreshToken } = await issue();
    await post('/auth/revoke', { refreshToken }).expect(201, { revoked: true });
    await post('/auth/refresh', { refreshToken }).expect(401);
  });
});
