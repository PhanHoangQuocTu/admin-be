import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiEnvelope,
  SuccessResponse,
} from '../../common/http/api-contract.js';
import { Role } from '../../database/entities/enums.js';
import { RequirePermissions } from './auth.decorators.js';
import { accountManagementRoles, Permission } from './permissions.js';

@ApiTags('Roles')
@ApiBearerAuth()
@Controller('admin/roles')
export class RolesController {
  @Get()
  @RequirePermissions(Permission.ROLES_READ)
  @SuccessResponse('ROLES_FETCHED', 'Đã tải danh sách vai trò và quyền.')
  @ApiOperation({ summary: 'List the console’s role-based permissions' })
  @ApiEnvelope({
    type: 'array',
    items: {
      type: 'object',
      required: ['role', 'permissions'],
      properties: {
        role: { type: 'string', enum: Object.values(Role) },
        permissions: { type: 'array', items: { type: 'string' } },
      },
    },
  })
  list() {
    return accountManagementRoles();
  }
}
