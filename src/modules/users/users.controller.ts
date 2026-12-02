import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiOperation,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  ApiEnvelope,
  SuccessResponse,
} from '../../common/http/api-contract.js';
import { Meta, type RequestMeta } from '../../common/http/request-meta.js';
import { UuidParam } from '../../common/http/validation.js';
import {
  CurrentUser,
  RequirePermissions,
} from '../authorization/auth.decorators.js';
import type { Principal } from '../authorization/auth.decorators.js';
import { Permission } from '../authorization/permissions.js';
import {
  BulkStatusResultDto,
  BulkUserStatusDto,
  ChangeUserRoleDto,
  ChangeUserStatusDto,
  CreateUserDto,
  RestoreUserDto,
  UpdateUserDto,
  UserResponseDto,
  UsersQueryDto,
} from './dto/users.dto.js';
import { UsersService } from './users.service.js';

const userEnvelope = { allOf: [{ $ref: getSchemaPath(UserResponseDto) }] };

@ApiTags('Admin Users')
@ApiExtraModels(UserResponseDto, BulkStatusResultDto)
@ApiBearerAuth()
@Controller('admin/users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions(Permission.USERS_READ)
  @SuccessResponse('USERS_FETCHED', 'Lấy danh sách người dùng thành công.')
  @ApiOperation({
    summary: 'List users',
    description:
      'ADMIN sees learners only; SUPER_ADMIN sees every role. Archived users are excluded unless status=ARCHIVED.',
  })
  @ApiEnvelope(
    { type: 'array', items: { $ref: getSchemaPath(UserResponseDto) } },
    200,
    true,
  )
  list(@CurrentUser() actor: Principal, @Query() query: UsersQueryDto) {
    return this.users.list(actor, query);
  }

  @Post()
  @RequirePermissions(Permission.USERS_CREATE)
  @SuccessResponse('USER_CREATED', 'Tạo người dùng thành công.')
  @ApiOperation({
    summary: 'Create a user',
    description:
      'ADMIN may create learners only. SUPER_ADMIN may also create ADMIN, which requires `initialPassword` (forced change at first login). SUPER_ADMIN cannot be created here.',
  })
  @ApiEnvelope(userEnvelope, 201)
  create(
    @CurrentUser() actor: Principal,
    @Body() input: CreateUserDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.users.create(actor, input, meta);
  }

  // Static segments are declared before `:id` routes.
  @Post('bulk-status')
  @HttpCode(200)
  @RequirePermissions(Permission.USERS_UPDATE)
  @SuccessResponse(
    'USERS_BULK_STATUS_UPDATED',
    'Cập nhật trạng thái hàng loạt thành công.',
  )
  @ApiOperation({ summary: 'Bulk activate/deactivate (all-or-nothing)' })
  @ApiEnvelope({ allOf: [{ $ref: getSchemaPath(BulkStatusResultDto) }] })
  bulkStatus(
    @CurrentUser() actor: Principal,
    @Body() input: BulkUserStatusDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.users.bulkStatus(actor, input, meta);
  }

  @Get(':id')
  @RequirePermissions(Permission.USERS_READ)
  @SuccessResponse('USER_FETCHED', 'Lấy thông tin người dùng thành công.')
  @ApiOperation({ summary: 'User details' })
  @ApiEnvelope(userEnvelope)
  get(@CurrentUser() actor: Principal, @UuidParam() id: string) {
    return this.users.get(actor, id);
  }

  @Patch(':id')
  @RequirePermissions(Permission.USERS_UPDATE)
  @SuccessResponse('USER_UPDATED', 'Cập nhật người dùng thành công.')
  @ApiOperation({
    summary: 'Update profile fields (fullName, email)',
    description: 'Role, status and credentials have dedicated operations.',
  })
  @ApiEnvelope(userEnvelope)
  update(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: UpdateUserDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.users.update(actor, id, input, meta);
  }

  @Patch(':id/status')
  @RequirePermissions(Permission.USERS_UPDATE)
  @SuccessResponse(
    'USER_STATUS_CHANGED',
    'Cập nhật trạng thái người dùng thành công.',
  )
  @ApiOperation({ summary: 'Activate or deactivate a user' })
  @ApiEnvelope(userEnvelope)
  changeStatus(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: ChangeUserStatusDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.users.changeStatus(actor, id, input, meta);
  }

  @Patch(':id/role')
  @RequirePermissions(Permission.ADMINS_ASSIGN_ROLE)
  @SuccessResponse(
    'USER_ROLE_CHANGED',
    'Cập nhật vai trò người dùng thành công.',
  )
  @ApiOperation({
    summary: 'Change role (SUPER_ADMIN only)',
    description:
      'LEARNER ↔ ADMIN only. SUPER_ADMIN is never assigned or removed through the API. Existing sessions of the target are revoked.',
  })
  @ApiEnvelope(userEnvelope)
  changeRole(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: ChangeUserRoleDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.users.changeRole(actor, id, input, meta);
  }

  @Delete(':id')
  @RequirePermissions(Permission.USERS_ARCHIVE)
  @SuccessResponse('USER_ARCHIVED', 'Lưu trữ người dùng thành công.')
  @ApiOperation({ summary: 'Archive a user (soft delete)' })
  @ApiEnvelope(userEnvelope)
  archive(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Meta() meta: RequestMeta,
  ) {
    return this.users.archive(actor, id, meta);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermissions(Permission.USERS_ARCHIVE)
  @SuccessResponse('USER_RESTORED', 'Khôi phục người dùng thành công.')
  @ApiOperation({ summary: 'Restore an archived user' })
  @ApiEnvelope(userEnvelope)
  restore(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: RestoreUserDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.users.restore(actor, id, input, meta);
  }
}
