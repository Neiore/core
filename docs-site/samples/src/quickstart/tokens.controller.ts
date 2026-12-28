import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import { NeioreAuthService, Public } from '@neiore/core';

@Controller('auth')
export class TokensController {
  constructor(private readonly auth: NeioreAuthService) {}

  @Public() // the caller has no token yet
  @Post('tokens')
  issue(@Body() body: { clientKey: string }) {
    // Replace this with your own check of who is asking.
    if (body.clientKey !== 'demo-key') {
      throw new UnauthorizedException();
    }
    return this.auth.generateTokens({ sub: 'user-1', roles: ['admin'] });
  }
}
