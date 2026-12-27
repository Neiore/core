import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { bearer, createApp } from './helpers';

import { AppModule } from '../src/strategies/app.module';

describe('custom strategies', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp(AppModule);
  });
  afterAll(() => app.close());
  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('authenticates with each strategy', async () => {
    await get('/machine/api-key').set('x-api-key', 'demo-api-key').expect(200);
    await get('/machine/api-key').set('x-api-key', 'bad').expect(401);
    await get('/machine/account').set('x-account-key', 'account-demo-key').expect(200);
    await get('/machine/either').set('x-api-key', 'demo-api-key').expect(200);
    await get('/machine/either')
      .set('authorization', await bearer(app, { sub: 'u1' }))
      .expect(200);
    await get('/machine/either').expect(401);
  });
});
