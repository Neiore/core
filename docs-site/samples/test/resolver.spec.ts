import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { bearer, createApp } from './helpers';

import { AppModule } from '../src/resolver/app.module';

describe('user resolver', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp(AppModule);
  });
  afterAll(() => app.close());
  const me = async (sub: string) =>
    request(app.getHttpServer())
      .get('/me')
      .set('authorization', await bearer(app, { sub }));

  it('maps known, unknown and suspended users', async () => {
    const ada = await me('sub-ada');
    expect(ada.status).toBe(200);
    expect(ada.body.id).toBe('u-ada');
    expect((await me('sub-ghost')).status).toBe(401);
    const bob = await me('sub-bob');
    expect(bob.status).toBe(403);
    expect(bob.body.message).toBe('Account suspended');
  });
});
