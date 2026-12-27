import { Controller, Get, Module } from '@nestjs/common';
import { AllowAuthenticated, AuthenticatedUser, CurrentUser, NeioreModule } from '@neiore/core';
import { AppUserResolver } from './app-user.resolver';
import { UsersService } from './users.service';

@Controller('me')
export class MeController {
  @AllowAuthenticated()
  @Get()
  me(@CurrentUser() user: AuthenticatedUser) {
    return user;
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
        userResolver: AppUserResolver,
      },
      authorization: { enabled: true, globalGuard: true },
    }),
  ],
  controllers: [MeController],
  providers: [UsersService, AppUserResolver], // your module builds the resolver
})
export class AppModule {}
