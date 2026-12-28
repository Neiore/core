import { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NeioreAuthService } from '@neiore/core';

export async function createApp(module: Type<unknown>): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [module] }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

export async function bearer(app: INestApplication, claims: { sub: string; [k: string]: unknown }) {
  const { accessToken } = await app.get(NeioreAuthService).generateTokens(claims);
  return `Bearer ${accessToken}`;
}
