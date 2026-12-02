import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  ApiEnvelope,
  SuccessResponse,
} from '../../common/http/api-contract.js';
import { RequirePermissions } from '../authorization/auth.decorators.js';
import { Permission } from '../authorization/permissions.js';
import { DashboardService } from './dashboard.service.js';

export class LimitQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

@ApiTags('Admin Dashboard')
@ApiBearerAuth()
@Controller('admin/dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('overview')
  @RequirePermissions(Permission.DASHBOARD_READ)
  @SuccessResponse(
    'DASHBOARD_OVERVIEW_FETCHED',
    'Lấy số liệu tổng quan thành công.',
  )
  @ApiOperation({
    summary: 'Headline statistics',
    description:
      'Learner counts exclude administrators and archived users. totalVocabularySenses counts non-archived senses of non-archived entries.',
  })
  @ApiEnvelope({ type: 'object' })
  overview() {
    return this.dashboard.overview();
  }

  @Get('cefr-distribution')
  @RequirePermissions(Permission.DASHBOARD_READ)
  @SuccessResponse('DASHBOARD_CEFR_FETCHED', 'Lấy phân bố CEFR thành công.')
  @ApiOperation({
    summary: 'Sense count per CEFR level (zero-filled, plus UNASSIGNED)',
  })
  @ApiEnvelope({ type: 'object' })
  cefrDistribution() {
    return this.dashboard.cefrDistribution();
  }

  @Get('category-distribution')
  @RequirePermissions(Permission.DASHBOARD_READ)
  @SuccessResponse(
    'DASHBOARD_CATEGORY_FETCHED',
    'Lấy phân bố chủ đề thành công.',
  )
  @ApiOperation({
    summary: 'Usage per category, most used first',
    description:
      'senseCount counts senses; entryCount counts distinct entries (an entry with two senses in one category counts once).',
  })
  @ApiEnvelope({ type: 'array', items: { type: 'object' } })
  categoryDistribution(@Query() query: LimitQueryDto) {
    return this.dashboard.categoryDistribution(query.limit ?? 10);
  }

  @Get('recent-users')
  @RequirePermissions(Permission.DASHBOARD_READ)
  @SuccessResponse(
    'DASHBOARD_RECENT_USERS_FETCHED',
    'Lấy người dùng mới thành công.',
  )
  @ApiOperation({ summary: 'Most recently created learners' })
  @ApiEnvelope({ type: 'array', items: { type: 'object' } })
  recentUsers(@Query() query: LimitQueryDto) {
    return this.dashboard.recentUsers(query.limit ?? 5);
  }

  @Get('recent-vocabulary')
  @RequirePermissions(Permission.DASHBOARD_READ)
  @SuccessResponse(
    'DASHBOARD_RECENT_VOCABULARY_FETCHED',
    'Lấy từ vựng mới cập nhật thành công.',
  )
  @ApiOperation({ summary: 'Most recently created or updated entries' })
  @ApiEnvelope({ type: 'array', items: { type: 'object' } })
  recentVocabulary(@Query() query: LimitQueryDto) {
    return this.dashboard.recentVocabulary(query.limit ?? 5);
  }
}
