import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoginAttempt } from '../../database/entities/login-attempt.entity.js';
import { User } from '../../database/entities/user.entity.js';
import { AuditModule } from '../audit/audit.module.js';
import {
  AuthenticationGuard,
  PermissionsGuard,
} from '../authorization/auth.guards.js';
import { RolesController } from '../authorization/roles.controller.js';
import { AuthCookieService } from './auth-cookie.service.js';
import { AuthMaintenanceService } from './auth-maintenance.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LoginThrottleService } from './login-throttle.service.js';
import { PasswordService } from './password.service.js';
import { SessionService } from './session.service.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([User, LoginAttempt]),
    JwtModule.register({}),
  ],
  controllers: [AuthController, RolesController],
  providers: [
    AuthService,
    AuthCookieService,
    AuthMaintenanceService,
    LoginThrottleService,
    PasswordService,
    SessionService,
    TokenService,
    { provide: APP_GUARD, useClass: AuthenticationGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
  exports: [AuthService, PasswordService, SessionService, LoginThrottleService],
})
export class AuthModule {}
