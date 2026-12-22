import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { type Request, type Response } from 'express';
import { z } from 'zod';
import { AppConfig } from '../../platform/config/app-config.js';
import { schemaRef } from '../../platform/openapi/schema-ref.js';
import { RateLimit } from '../../platform/rate-limit/rate-limit.guard.js';
import { Auth, type AuthContext, SignedIn } from './auth-context.js';
import {
  acceptedSchema,
  csrfResponseSchema,
  emailOnlySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  sessionResponseSchema,
  tokenSchema,
  verifiedSchema,
} from './identity.schemas.js';
import { IdentityService, toMe } from './identity.service.js';
import { clearSessionCookie, setSessionCookie } from './session-cookie.js';
import { SessionStore } from './session.store.js';

const ACCEPTED = { status: 'accepted' } as const;

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly secure: boolean;

  constructor(
    private readonly identity: IdentityService,
    private readonly sessions: SessionStore,
    config: AppConfig,
  ) {
    this.secure = config.sessionCookieSecure;
  }

  @Post('register')
  @HttpCode(202)
  @RateLimit('register', { limit: 10, windowSeconds: 3600 })
  @ApiResponse({ status: 202, schema: schemaRef(acceptedSchema) })
  async register(
    @Body({ schema: registerSchema }) body: z.infer<typeof registerSchema>,
    @Req() req: Request,
  ) {
    await this.identity.register(body, req);
    return ACCEPTED;
  }

  @Post('verify-email')
  @HttpCode(200)
  @RateLimit('verify_email', { limit: 30, windowSeconds: 3600 })
  @ApiResponse({ status: 200, schema: schemaRef(verifiedSchema) })
  async verifyEmail(
    @Body({ schema: tokenSchema }) body: z.infer<typeof tokenSchema>,
    @Req() req: Request,
  ) {
    await this.identity.verifyEmail(body.token, req);
    return { status: 'verified' } as const;
  }

  @Post('verify-email/resend')
  @HttpCode(202)
  @RateLimit('verify_resend_ip', { limit: 20, windowSeconds: 3600 })
  @ApiResponse({ status: 202, schema: schemaRef(acceptedSchema) })
  async resend(@Body({ schema: emailOnlySchema }) body: z.infer<typeof emailOnlySchema>) {
    await this.identity.resendVerification(body.email);
    return ACCEPTED;
  }

  @Post('login')
  @HttpCode(200)
  @RateLimit('login_ip', { limit: 50, windowSeconds: 900 })
  @ApiResponse({ status: 200, schema: schemaRef(sessionResponseSchema) })
  async login(
    @Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, sid, session } = await this.identity.login(body, req);
    setSessionCookie(res, this.secure, sid, this.sessions.absoluteTimeoutMs);
    return { user: toMe(user), csrfToken: session.csrfToken };
  }

  @Post('logout')
  @HttpCode(204)
  @SignedIn()
  async logout(@Auth() auth: AuthContext, @Res({ passthrough: true }) res: Response) {
    await this.identity.logout(auth.session);
    clearSessionCookie(res, this.secure);
  }

  @Post('logout-all')
  @HttpCode(204)
  @SignedIn()
  async logoutAll(
    @Auth() auth: AuthContext,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.identity.logoutAll(auth.user, req);
    clearSessionCookie(res, this.secure);
  }

  @Get('csrf')
  @SignedIn()
  @ApiResponse({ status: 200, schema: schemaRef(csrfResponseSchema) })
  csrf(@Auth() auth: AuthContext) {
    return { csrfToken: auth.session.csrfToken };
  }

  @Post('password/forgot')
  @HttpCode(202)
  @RateLimit('password_forgot_ip', { limit: 20, windowSeconds: 3600 })
  @ApiResponse({ status: 202, schema: schemaRef(acceptedSchema) })
  async forgot(
    @Body({ schema: emailOnlySchema }) body: z.infer<typeof emailOnlySchema>,
    @Req() req: Request,
  ) {
    await this.identity.forgotPassword(body.email, req);
    return ACCEPTED;
  }

  @Post('password/reset')
  @HttpCode(204)
  @RateLimit('password_reset_ip', { limit: 20, windowSeconds: 3600 })
  async reset(
    @Body({ schema: resetPasswordSchema }) body: z.infer<typeof resetPasswordSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.identity.resetPassword(body.token, body.password, req);
    clearSessionCookie(res, this.secure);
  }
}
