import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AppLogger } from '../../infrastructure/logger/app-logger.js';
import { HealthService } from './health.service.js';

@Injectable()
export class HealthJob {
  constructor(
    private readonly health: HealthService,
    private readonly logger: AppLogger,
  ) {}

  @Cron(CronExpression.EVERY_HOUR, {
    name: 'hourly-health-check',
    timeZone: 'UTC',
    waitForCompletion: true,
  })
  async run(): Promise<void> {
    const started = performance.now();
    const report = await this.health.check();
    const entry = {
      event: 'scheduled_health_check',
      ...report,
      durationMs: Math.round(performance.now() - started),
    };
    if (report.status === 'ok') this.logger.log(entry, HealthJob.name);
    else this.logger.error(entry, undefined, HealthJob.name);
  }
}
