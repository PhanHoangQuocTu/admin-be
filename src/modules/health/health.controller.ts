import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthService } from './health.service.js';
import { Public } from '../authorization/auth.decorators.js';
import { ApiEnvelope } from '../../common/http/api-contract.js';
@Controller('health')
@ApiTags('Health')
@Public()
@SkipThrottle()
export class HealthController {
  constructor(private readonly health: HealthService) {}
  @Get()
  @ApiEnvelope({
    type: 'object',
    required: ['status', 'checks'],
    properties: {
      status: { type: 'string', enum: ['ok'] },
      checks: {
        type: 'object',
        properties: { database: { type: 'string', enum: ['up'] } },
      },
    },
  })
  check() {
    return this.health.assertReady();
  }
  @Get('live')
  @ApiEnvelope({
    type: 'object',
    properties: { status: { type: 'string', enum: ['ok'] } },
  })
  live() {
    return { status: 'ok' };
  }
  @Get('ready')
  @ApiEnvelope({
    type: 'object',
    properties: { status: { type: 'string', enum: ['ok'] } },
  })
  async ready() {
    await this.health.assertReady();
    return { status: 'ok' };
  }
}
