import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';
import { AppAbilities } from './abilities';
import { ArticlesController } from './articles.controller';
import {
  ArticleLoader,
  ArticlesService,
  DraftResolver,
  UnpublishedPolicy,
} from './articles';

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        globalGuard: true,
        jwt: {
          secret: process.env.JWT_SECRET as string,
          issuer: 'https://api.example.com',
          audience: 'example-api',
        },
      },
      authorization: { enabled: true, globalGuard: true, abilityFactory: AppAbilities },
    }),
  ],
  controllers: [ArticlesController],
  providers: [
    AppAbilities,
    ArticlesService,
    ArticleLoader,
    DraftResolver,
    UnpublishedPolicy,
  ],
})
export class AppModule {}
