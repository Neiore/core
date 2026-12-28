import { Injectable, Module } from '@nestjs/common';
import { NeioreModule } from '@neiore/core';

/** Your own configuration service (or ConfigService from @nestjs/config). */
@Injectable()
export class Settings {
  required(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
  }
}

@Module({ providers: [Settings], exports: [Settings] })
export class SettingsModule {}

@Module({
  imports: [
    NeioreModule.forRootAsync({
      imports: [SettingsModule],
      inject: [Settings],
      useFactory: (settings: Settings) => ({
        authentication: {
          globalGuard: true,
          jwt: {
            secret: settings.required('JWT_SECRET'),
            issuer: 'https://api.example.com',
            audience: 'example-api',
          },
        },
      }),
    }),
  ],
})
export class AppModule {}
