import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        globalGuard: true,
        jwt: {
          algorithm: 'RS256',
          jwksUri: 'https://keys.example.com/.well-known/jwks.json',
          issuer: 'https://keys.example.com/', // required with jwksUri
          audience: 'example-api', // required with jwksUri
          jwksTimeoutMs: 5000,
        },
      },
    }),
  ],
})
export class JwksModule {}
