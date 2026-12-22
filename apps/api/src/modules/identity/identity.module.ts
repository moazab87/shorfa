import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { IdentityService } from './identity.service.js';
import { MeController } from './me.controller.js';
import { PasswordHasher } from './password-hasher.js';
import { SessionStore } from './session.store.js';

@Module({
  controllers: [AuthController, MeController],
  providers: [IdentityService, PasswordHasher, SessionStore, AuthGuard],
  exports: [AuthGuard, SessionStore],
})
export class IdentityModule {}
