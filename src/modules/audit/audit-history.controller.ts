import { Controller, Get, Query } from '@nestjs/common';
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
import { UuidParam } from '../../common/http/validation.js';
import { RequirePermissions } from '../authorization/auth.decorators.js';
import { Permission } from '../authorization/permissions.js';
import {
  AuditDetailDto,
  AuditPageDto,
  AuditQueryDto,
} from './audit-history.dto.js';
import { AuditHistoryRepository } from './audit-history.repository.js';

@ApiTags('Admin Audit')
@ApiExtraModels(AuditDetailDto, AuditPageDto)
@ApiBearerAuth()
@Controller('admin/audit-logs')
export class AuditHistoryController {
  constructor(private readonly history: AuditHistoryRepository) {}

  @Get()
  @RequirePermissions(Permission.AUDIT_READ)
  @ApiOperation({
    summary: 'List account events, newest first (cursor pagination)',
  })
  @ApiEnvelope({ allOf: [{ $ref: getSchemaPath(AuditPageDto) }] })
  @SuccessResponse('AUDIT_LOGS_FETCHED', 'Lấy lịch sử hoạt động thành công.')
  list(@Query() query: AuditQueryDto): Promise<AuditPageDto> {
    return this.history.list(query);
  }

  @Get(':id')
  @RequirePermissions(Permission.AUDIT_READ)
  @ApiOperation({ summary: 'Read an account event and its public changes' })
  @ApiEnvelope({ allOf: [{ $ref: getSchemaPath(AuditDetailDto) }] })
  @SuccessResponse('AUDIT_LOG_FETCHED', 'Lấy chi tiết hoạt động thành công.')
  detail(@UuidParam() id: string): Promise<AuditDetailDto> {
    return this.history.detail(id);
  }
}
