import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { bearer, createApp } from './helpers';

import { AppModule } from '../src/authorization/app.module';

describe('authorization', () => {
  let app: INestApplication;
  let author: string;
  let other: string;
  let admin: string;
  let editor: string;
  beforeAll(async () => {
    app = await createApp(AppModule);
    author = await bearer(app, { sub: 'u1' });
    other = await bearer(app, { sub: 'u9' });
    admin = await bearer(app, { sub: 'a', roles: ['admin'] });
    editor = await bearer(app, {
      sub: 'e',
      roles: ['editor'],
      permissions: ['articles.read', 'articles.export'],
    });
  });
  afterAll(() => app.close());

  const call = async (method: 'get' | 'post' | 'patch' | 'delete', path: string, auth: string) =>
    (await request(app.getHttpServer())[method](path).set('authorization', auth)).status;

  it('roles, permissions, abilities', async () => {
    expect(await call('get', '/articles/dashboard', editor)).toBe(200);
    expect(await call('get', '/articles/dashboard', other)).toBe(403);
    expect(await call('get', '/articles/export', editor)).toBe(200);
    expect(await call('get', '/articles/export', admin)).toBe(403);
    expect(await call('get', '/articles', other)).toBe(200);
  });

  it('resources, conditions, policies', async () => {
    expect(await call('patch', '/articles/1', author)).toBe(200);
    expect(await call('patch', '/articles/1', other)).toBe(403);
    expect(await call('patch', '/articles/404', author)).toBe(404);
    expect(await call('delete', '/articles/1', admin)).toBe(200);
    expect(await call('delete', '/articles/1', author)).toBe(200);
    expect(await call('delete', '/articles/1', other)).toBe(403);
    expect(await call('post', '/articles/1/publish', other)).toBe(201);
    expect(await call('post', '/articles/2/publish', other)).toBe(403);
    expect(await call('get', '/articles/preview', editor)).toBe(200);
    expect(await call('get', '/articles/preview', other)).toBe(403);
  });

  it('programmatic check', async () => {
    expect(await call('post', '/articles/1/archive', author)).toBe(201);
    expect(await call('post', '/articles/1/archive', admin)).toBe(201);
  });
});
