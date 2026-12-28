import { Controller, Get, Module, Post, UseGuards } from '@nestjs/common';
import {
  AuthenticatedUser,
  AuthorizationGuard,
  CurrentUser,
  NeioreAuthGuard,
  NeioreAuthService,
  NeioreModule,
  Public,
  Roles,
  UseStrategy,
} from '@neiore/core';
import { ApiKeyStrategy } from '../strategies/api-key.strategy';

@Controller()
export class PerRouteController {
  constructor(private readonly auth: NeioreAuthService) {}

  @Get('open') // no guard: not protected, because nothing is global
  open() {
    return 'open';
  }

  @UseGuards(NeioreAuthGuard, AuthorizationGuard) // order matters
  @Roles('admin')
  @Get('admin')
  admin() {
    return 'admin';
  }

  // Exchanges an API key for tokens: public for global guards, but the strategy still runs.
  @Public()
  @UseStrategy('api-key')
  @UseGuards(NeioreAuthGuard)
  @Post('token')
  token(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.generateTokens({ sub: user.id });
  }
}

@Module({
  imports: [
    NeioreModule.forRoot({
      authentication: {
        jwt: {
          secret: process.env.JWT_SECRET as string,
          issuer: 'https://api.example.com',
          audience: 'example-api',
        },
        strategies: [
          {
            name: 'api-key',
            strategy: new ApiKeyStrategy(new Map([['demo-api-key', 'reporting-service']])),
          },
        ],
      },
      authorization: { enabled: true },
    }),
  ],
  controllers: [PerRouteController],
})
export class AppModule {}
