import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface HealthReport {
  status: 'ok' | 'error';
  checks: { database: 'up' | 'down' };
}

@Injectable()
export class HealthService {
  constructor(private readonly database: DataSource) {}

  async check(): Promise<HealthReport> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        this.database.query('SELECT 1'),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error('Dependency timeout')),
            1500,
          );
        }),
      ]);
      return { status: 'ok', checks: { database: 'up' } };
    } catch {
      return { status: 'error', checks: { database: 'down' } };
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  async assertReady(): Promise<HealthReport> {
    const report = await this.check();
    if (report.status !== 'ok')
      throw new ServiceUnavailableException('Service is not ready');
    return report;
  }
}
