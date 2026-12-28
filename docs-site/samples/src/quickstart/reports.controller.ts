import { Controller, Get } from '@nestjs/common';
import { AllowAuthenticated, AuthenticatedUser, CurrentUser, Public, Roles } from '@neiore/core';

@Controller('reports')
export class ReportsController {
  @Public()
  @Get('status')
  status() {
    return { ok: true };
  }

  @AllowAuthenticated() // any authenticated user
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return { id: user.id, roles: user.roles };
  }

  @Roles('admin')
  @Get()
  list(@CurrentUser('id') userId: string) {
    return { requestedBy: userId };
  }

  @Get('forgotten') // no rule at all: denied with 403
  forgotten() {
    return 'never returned';
  }
}
