import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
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

class UserTrackingQueryDto {
  @ApiPropertyOptional({ enum: ['30', '60'], default: '30' })
  @IsOptional()
  @IsIn(['30', '60'])
  windowMinutes?: '30' | '60';
}

@ApiTags('Admin Dashboard')
@ApiBearerAuth()
@Controller('admin/dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('user-tracking')
  @RequirePermissions(Permission.USERS_READ)
  @SuccessResponse(
    'USER_TRACKING_FETCHED',
    'Lấy số liệu theo dõi người dùng thành công.',
  )
  @ApiOperation({
    summary: 'Successful user sign-ins and new user accounts by day',
  })
  @ApiEnvelope({ type: 'object' })
  userTracking(@Query() query: UserTrackingQueryDto) {
    return this.dashboard.userTracking(query.windowMinutes === '60' ? 60 : 30);
  }

  @Get('overview')
  @RequirePermissions(Permission.DASHBOARD_READ)
  @SuccessResponse(
    'DASHBOARD_OVERVIEW_FETCHED',
    'Lấy số liệu tổng quan thành công.',
  )
  @ApiOperation({
    summary: 'Headline statistics',
    description: 'User counts exclude administrators and archived users.',
  })
  @ApiEnvelope({ type: 'object' })
  overview() {
    return this.dashboard.overview();
  }

  @Get('recent-users')
  @RequirePermissions(Permission.DASHBOARD_READ)
  @SuccessResponse(
    'DASHBOARD_RECENT_USERS_FETCHED',
    'Lấy người dùng mới thành công.',
  )
  @ApiOperation({ summary: 'Most recently created users' })
  @ApiEnvelope({ type: 'array', items: { type: 'object' } })
  recentUsers(@Query() query: LimitQueryDto) {
    return this.dashboard.recentUsers(query.limit ?? 5);
  }
}
