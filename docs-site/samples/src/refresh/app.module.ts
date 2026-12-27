import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';
import { MemoryRefreshTokenStore } from './memory-refresh-store';
import { TokenController } from './token.controller';

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        globalGuard: true,
        jwt: {
          secret: process.env.JWT_SECRET as string,
          issuer: 'https://api.example.com',
          audience: 'example-api',
          expiresIn: '15m',
          refreshToken: {
            secret: process.env.JWT_REFRESH_SECRET as string, // must differ from the access secret
            expiresIn: '7d', // lifetime of one refresh token
            absoluteExpiresIn: '30d', // end of the whole session
          },
        },
        refreshTokenStore: MemoryRefreshTokenStore, // a class is built by Nest
      },
    }),
  ],
  controllers: [TokenController],
  providers: [MemoryRefreshTokenStore],
})
export class AppModule {}
