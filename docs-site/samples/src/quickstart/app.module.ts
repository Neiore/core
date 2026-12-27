import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';
import { ReportsController } from './reports.controller';
import { TokensController } from './tokens.controller';

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        globalGuard: true, // every route needs a valid token unless it is @Public()
        jwt: {
          secret: process.env.JWT_SECRET as string, // at least 32 characters
          issuer: 'https://api.example.com',
          audience: 'example-api',
        },
      },
      authorization: {
        enabled: true,
        globalGuard: true, // every route must declare a rule (fail closed)
      },
    }),
  ],
  controllers: [TokensController, ReportsController],
})
export class AppModule {}
