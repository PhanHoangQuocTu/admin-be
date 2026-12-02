import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';
import { HealthJob } from './health.job.js';
@Module({
  controllers: [HealthController],
  providers: [HealthService, HealthJob],
})
export class HealthModule {}
