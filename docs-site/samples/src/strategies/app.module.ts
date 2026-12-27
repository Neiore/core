import { Controller, Get, Module } from '@nestjs/common';
import {
  AllowAuthenticated,
  AuthenticatedUser,
  CurrentUser,
  NeioreModule,
  UseStrategy,
} from '@neiore/core';
import { AccountKeyStrategy, AccountsService } from './account-key.strategy';
import { ApiKeyStrategy } from './api-key.strategy';

@Controller('machine')
export class MachineController {
  @UseStrategy('api-key') // only this strategy is consulted
  @AllowAuthenticated()
  @Get('api-key')
  apiKey(@CurrentUser() user: AuthenticatedUser) {
    return { id: user.id };
  }

  @UseStrategy('account-key')
  @AllowAuthenticated()
  @Get('account')
  account(@CurrentUser() user: AuthenticatedUser) {
    return { id: user.id };
  }

  @UseStrategy('jwt', 'api-key') // either credential works, first success wins
  @AllowAuthenticated()
  @Get('either')
  either(@CurrentUser() user: AuthenticatedUser) {
    return { id: user.id };
  }
}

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
        strategies: [
          // an instance
          {
            name: 'api-key',
            strategy: new ApiKeyStrategy(new Map([['demo-api-key', 'reporting-service']])),
          },
          // a class, built by your application container
          { name: 'account-key', strategy: AccountKeyStrategy },
        ],
      },
      authorization: { enabled: true, globalGuard: true },
    }),
  ],
  controllers: [MachineController],
  providers: [AccountsService, AccountKeyStrategy],
})
export class AppModule {}
