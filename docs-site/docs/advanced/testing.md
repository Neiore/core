---
title: Testing
sidebar_position: 7
---

Test through HTTP with real tokens, so that guards and rules are exercised.

```ts title="test/helpers.ts"
export async function createApp(module: Type<unknown>) {
  const ref = await Test.createTestingModule({ imports: [module] }).compile();
  const app = ref.createNestApplication();
  await app.init();
  return app;
}

export async function bearer(app: INestApplication, claims: { sub: string; [k: string]: unknown }) {
  const { accessToken } = await app.get(NeioreAuthService).generateTokens(claims);
  return `Bearer ${accessToken}`;
}
```

```ts title="test/reports.spec.ts"
await request(app.getHttpServer()).get('/reports').expect(401);
await request(app.getHttpServer())
  .get('/reports')
  .set('authorization', await bearer(app, { sub: 'u1', roles: ['admin'] }))
  .expect(200);
```

Set test secrets in the environment **before** the module file is imported, because `forRoot` reads them at import.

## What to cover

- `401` without a token.
- `403` for a user without the role, and for another user's entity.
- `404` for a missing entity.
- Refresh reuse is rejected, against your real store.
- Two concurrent `consume` calls: only one returns `true`.

Override your own providers (user service, repository) with `overrideProvider`, rather than switching guards off.
