import { Body, Controller, Get, HttpCode, Patch, Post, Req } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { type Request } from 'express';
import { z } from 'zod';
import { schemaRef } from '../../platform/openapi/schema-ref.js';
import { RateLimit } from '../../platform/rate-limit/rate-limit.guard.js';
import { Auth, type AuthContext, SignedIn } from './auth-context.js';
import {
  acceptedSchema,
  changeEmailSchema,
  changePasswordSchema,
  meSchema,
  updateProfileSchema,
} from './identity.schemas.js';
import { IdentityService, toMe } from './identity.service.js';

/** The signed-in user's own account. Works before email verification (M01-F02.AC3). */
@ApiTags('me')
@Controller('me')
@SignedIn()
export class MeController {
  constructor(private readonly identity: IdentityService) {}

  @Get()
  @ApiResponse({ status: 200, schema: schemaRef(meSchema) })
  me(@Auth() auth: AuthContext) {
    return toMe(auth.user);
  }

  @Patch()
  @ApiResponse({ status: 200, schema: schemaRef(meSchema) })
  async update(
    @Auth() auth: AuthContext,
    @Body({ schema: updateProfileSchema }) body: z.infer<typeof updateProfileSchema>,
    @Req() req: Request,
  ) {
    return toMe(await this.identity.updateProfile(auth.user, body, req));
  }

  @Post('password')
  @HttpCode(204)
  @RateLimit('password_change', { limit: 10, windowSeconds: 3600 })
  async changePassword(
    @Auth() auth: AuthContext,
    @Body({ schema: changePasswordSchema }) body: z.infer<typeof changePasswordSchema>,
    @Req() req: Request,
  ) {
    await this.identity.changePassword(
      auth.user,
      auth.session,
      body.currentPassword,
      body.newPassword,
      req,
    );
  }

  @Post('email')
  @HttpCode(202)
  @RateLimit('email_change', { limit: 10, windowSeconds: 3600 })
  @ApiResponse({ status: 202, schema: schemaRef(acceptedSchema) })
  async changeEmail(
    @Auth() auth: AuthContext,
    @Body({ schema: changeEmailSchema }) body: z.infer<typeof changeEmailSchema>,
    @Req() req: Request,
  ) {
    await this.identity.requestEmailChange(auth.user, body.newEmail, body.currentPassword, req);
    return { status: 'accepted' } as const;
  }
}
