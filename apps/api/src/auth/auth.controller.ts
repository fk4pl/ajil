import { Body, Controller, Get, HttpCode, Post, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import { AUTH_COOKIE } from '../common/auth/auth-user';
import type { AuthUser } from '../common/auth/auth-user';
import { DEFAULT_TOKEN_LIFETIME, tokenLifetimeMs } from '../common/auth/token-lifetime';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  /** At most 5 login attempts per minute per client (brute-force protection). */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: AuthUser }> {
    const { token, user } = await this.auth.login(dto.email, dto.password);
    response.cookie(AUTH_COOKIE, token, this.cookieOptions());
    return { user };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) response: Response): void {
    response.clearCookie(AUTH_COOKIE, { ...this.cookieOptions(), maxAge: undefined });
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser): Promise<{ user: AuthUser }> {
    return { user: await this.auth.me(user.id) };
  }

  /**
   * httpOnly: JavaScript cannot read the token (XSS protection); sameSite: CSRF protection.
   * The cookie lives exactly as long as the JWT inside it (JWT_EXPIRES_IN).
   */
  private cookieOptions(): CookieOptions {
    const lifetime = this.config.get<string>('JWT_EXPIRES_IN', DEFAULT_TOKEN_LIFETIME);
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get('NODE_ENV') === 'production',
      path: '/',
      maxAge: tokenLifetimeMs(lifetime) ?? undefined,
    };
  }
}
