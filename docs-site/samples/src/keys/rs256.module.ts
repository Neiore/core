import { Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        globalGuard: true,
        jwt: {
          algorithm: 'RS256',
          publicKey: process.env.JWT_PUBLIC_KEY, // verifies
          privateKey: process.env.JWT_PRIVATE_KEY, // only needed to issue tokens
          issuer: 'https://api.example.com',
          audience: 'example-api',
        },
      },
    }),
  ],
})
export class Rs256Module {}
