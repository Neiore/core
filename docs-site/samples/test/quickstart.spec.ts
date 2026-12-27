import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './helpers';

import { AppModule } from '../src/quickstart/app.module';

describe('quick start', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp(AppModule);
  });
  afterAll(() => app.close());

  const token = async () =>
    (await request(app.getHttpServer()).post('/auth/tokens').send({ clientKey: 'demo-key' })).body
      .accessToken as string;

  it('behaves as the tutorial says', async () => {
    const http = () => request(app.getHttpServer());
    const t = await token();
    await http().get('/reports/status').expect(200);
    await http().post('/auth/tokens').send({ clientKey: 'nope' }).expect(401);
    await http().get('/reports').expect(401);
    await http().get('/reports').auth(t, { type: 'bearer' }).expect(200, { requestedBy: 'user-1' });
    await http().get('/reports/me').auth(t, { type: 'bearer' }).expect(200);
    await http().get('/reports/forgotten').auth(t, { type: 'bearer' }).expect(403);
  });
});
