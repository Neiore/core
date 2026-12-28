import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import { NeioreAuthService, Public } from '@neiore/core';

@Public() // these routes are authenticated by the credential in the body
@Controller('auth')
export class TokenController {
  constructor(private readonly auth: NeioreAuthService) {}

  @Post('token')
  issue(@Body() body: { clientKey: string }) {
    if (body.clientKey !== 'demo-key') throw new UnauthorizedException();
    return this.auth.generateTokens({ sub: 'user-1', roles: ['reader'] });
  }

  @Post('refresh')
  refresh(@Body() body: { refreshToken: string }) {
    // The callback reloads claims, so a role change applies at the next rotation.
    return this.auth.refreshTokens(body.refreshToken, (claims) => ({
      ...claims,
      roles: this.rolesOf(claims.sub),
    }));
  }

  @Post('revoke')
  async revoke(@Body() body: { refreshToken: string }) {
    await this.auth.revokeRefreshToken(body.refreshToken);
    return { revoked: true };
  }

  private rolesOf(_userId: string): string[] {
    return ['reader']; // read them from your own data
  }
}
