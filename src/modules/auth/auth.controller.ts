import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiOperation,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  ApiEnvelope,
  SuccessResponse,
} from '../../common/http/api-contract.js';
import { Meta, type RequestMeta } from '../../common/http/request-meta.js';
import {
  AllowPendingPasswordChange,
  CurrentUser,
  Public,
  RequirePermissions,
} from '../authorization/auth.decorators.js';
import type { Principal } from '../authorization/auth.decorators.js';
import { AuthCookieService } from './auth-cookie.service.js';
import { AuthService } from './auth.service.js';
import {
  AuthUserDto,
  ChangePasswordDto,
  LoginDto,
  LoginResponseDto,
  MeResponseDto,
  UpdateOwnProfileDto,
} from './dto/auth.dto.js';

@ApiTags('Admin Authentication')
@ApiExtraModels(AuthUserDto, LoginResponseDto, MeResponseDto)
@Throttle({ default: { limit: 30, ttl: 60000 } })
@Controller('admin/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: AuthCookieService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @SuccessResponse('LOGIN_SUCCESS', 'Đăng nhập thành công.')
  @ApiOperation({
    summary: 'Admin login',
    description:
      'Creates an admin session. When `requiresPasswordChange` is true, complete profile and password setup before accessing admin resources.',
  })
  @ApiEnvelope({ allOf: [{ $ref: getSchemaPath(LoginResponseDto) }] })
  async login(
    @Body() input: LoginDto,
    @Meta() meta: RequestMeta,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(input, meta);
    this.cookies.set(response, result.refreshToken, result.refreshExpiresAt);
    return result.body;
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @SuccessResponse('TOKEN_REFRESHED', 'Làm mới phiên đăng nhập thành công.')
  @ApiOperation({
    summary: 'Rotate the refresh token',
    description:
      'Reads the refresh cookie, rotates it and returns a new access token. Re-using a rotated token revokes the whole session family.',
  })
  @ApiEnvelope({ allOf: [{ $ref: getSchemaPath(LoginResponseDto) }] })
  async refresh(
    @Req() request: Request,
    @Meta() meta: RequestMeta,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.cookies.assertTrustedOrigin(request);
    const result = await this.auth.refresh(this.cookies.read(request), meta);
    this.cookies.set(response, result.refreshToken, result.refreshExpiresAt);
    return result.body;
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  @SuccessResponse('LOGOUT_SUCCESS', 'Đăng xuất thành công.')
  @ApiOperation({
    summary: 'Logout current session',
    description:
      'Idempotent. Revokes the session identified by the refresh cookie and clears it; allowed while a password change is pending.',
  })
  @ApiEnvelope({ type: 'object', nullable: true })
  async logout(
    @Req() request: Request,
    @Meta() meta: RequestMeta,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.cookies.assertTrustedOrigin(request);
    await this.auth.logout(this.cookies.read(request), meta);
    this.cookies.clear(response);
    return null;
  }

  @ApiBearerAuth()
  @RequirePermissions()
  @Post('logout-all')
  @HttpCode(200)
  @SuccessResponse('LOGOUT_ALL_SUCCESS', 'Đã đăng xuất khỏi tất cả thiết bị.')
  @ApiOperation({ summary: 'Revoke every session of the current admin' })
  @ApiEnvelope({ type: 'object', nullable: true })
  async logoutAll(
    @CurrentUser() user: Principal,
    @Meta() meta: RequestMeta,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logoutAll(user, meta);
    this.cookies.clear(response);
    return null;
  }

  @ApiBearerAuth()
  @RequirePermissions()
  @AllowPendingPasswordChange()
  @Get('me')
  @SuccessResponse(
    'CURRENT_USER_FETCHED',
    'Lấy thông tin tài khoản thành công.',
  )
  @ApiOperation({ summary: 'Current authenticated admin' })
  @ApiEnvelope({ allOf: [{ $ref: getSchemaPath(MeResponseDto) }] })
  me(@CurrentUser() user: Principal) {
    return this.auth.me(user);
  }

  @ApiBearerAuth()
  @RequirePermissions()
  @Patch('me')
  @SuccessResponse('USER_UPDATED', 'Cập nhật hồ sơ thành công.')
  @ApiOperation({
    summary: 'Update the authenticated administrator’s display name',
  })
  @ApiEnvelope({ allOf: [{ $ref: getSchemaPath(AuthUserDto) }] })
  updateOwnProfile(
    @CurrentUser() user: Principal,
    @Body() input: UpdateOwnProfileDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.auth.updateOwnProfile(user, input, meta);
  }

  @ApiBearerAuth()
  @RequirePermissions()
  @AllowPendingPasswordChange()
  @Post('change-password')
  @HttpCode(200)
  @SuccessResponse(
    'PASSWORD_CHANGED',
    'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.',
  )
  @ApiOperation({
    summary: 'Change own password or complete first-time setup',
    description:
      'Pending accounts must submit fullName with their password change. Saves both together and revokes every session, including the current one. Sign in again with the new password.',
  })
  @ApiEnvelope({ type: 'object', nullable: true })
  async changePassword(
    @CurrentUser() user: Principal,
    @Body() input: ChangePasswordDto,
    @Meta() meta: RequestMeta,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.changePassword(user, input, meta);
    this.cookies.clear(response);
    return null;
  }
}
