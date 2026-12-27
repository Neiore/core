import request from 'supertest';
import { AppModule } from '../src/per-route/app.module';
import { bearer, createApp } from './helpers';

describe('per-route guards', () => {
  it('protects only where asked, and runs a strategy on a public route', async () => {
    const app = await createApp(AppModule);
    const http = () => request(app.getHttpServer());
    await http().get('/open').expect(200);
    await http().get('/admin').expect(401);
    await http()
      .get('/admin')
      .set('authorization', await bearer(app, { sub: 'u1' }))
      .expect(403);
    await http()
      .get('/admin')
      .set('authorization', await bearer(app, { sub: 'u1', roles: ['admin'] }))
      .expect(200);
    await http().post('/token').expect(401);
    await http().post('/token').set('x-api-key', 'demo-api-key').expect(201);
    await app.close();
  });
});
