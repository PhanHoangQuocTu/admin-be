import { Test } from '@nestjs/testing';
import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { AppLogger } from '../../infrastructure/logger/app-logger.js';
import { HealthService } from './health.service.js';
import { HealthJob } from './health.job.js';

describe('health checks and hourly scheduling', () => {
  const query = vi.fn();
  const logger = { log: vi.fn(), error: vi.fn() };

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  async function fixture(scheduled = false) {
    const module = await Test.createTestingModule({
      imports: scheduled ? [ScheduleModule.forRoot()] : [],
      providers: [
        HealthService,
        HealthJob,
        { provide: DataSource, useValue: { query } },
        { provide: AppLogger, useValue: logger },
      ],
    }).compile();
    await module.init();
    return module;
  }

  it('reports healthy database and logs a successful scheduled check', async () => {
    query.mockResolvedValue([{ result: 1 }]);
    const module = await fixture();
    try {
      expect(await module.get(HealthService).assertReady()).toEqual({
        status: 'ok',
        checks: { database: 'up' },
      });
      await module.get(HealthJob).run();
      expect(logger.log).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'scheduled_health_check',
          status: 'ok',
          durationMs: expect.any(Number),
        }),
        'HealthJob',
      );
      expect(logger.error).not.toHaveBeenCalled();
    } finally {
      await module.close();
    }
  });

  it('returns a safe failure and logs an unhealthy check without throwing from cron', async () => {
    query.mockRejectedValue(new Error('private database credential'));
    const module = await fixture();
    try {
      expect(await module.get(HealthService).check()).toEqual({
        status: 'error',
        checks: { database: 'down' },
      });
      await expect(module.get(HealthService).assertReady()).rejects.toThrow(
        'Service is not ready',
      );
      await expect(module.get(HealthJob).run()).resolves.toBeUndefined();
      expect(logger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'error',
          checks: { database: 'down' },
        }),
        undefined,
        'HealthJob',
      );
      expect(JSON.stringify(logger.error.mock.calls)).not.toContain('private');
    } finally {
      await module.close();
    }
  });

  it('bounds a stalled database probe to 1500ms and clears the timer', async () => {
    vi.useFakeTimers();
    query.mockImplementation(() => new Promise(() => undefined));
    const module = await fixture();
    try {
      const result = module.get(HealthService).check();
      await vi.advanceTimersByTimeAsync(1500);
      expect(await result).toEqual({
        status: 'error',
        checks: { database: 'down' },
      });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      await module.close();
    }
  });

  it('registers one hourly UTC job, invokes real health logic, and stops it on shutdown', async () => {
    query.mockResolvedValue([]);
    const module = await fixture(true);
    const registry = module.get(SchedulerRegistry);
    const job = registry.getCronJob('hourly-health-check');
    try {
      expect(registry.getCronJobs().size).toBe(1);
      const [first, second] = job.nextDates(2);
      expect(first?.minute).toBe(0);
      expect(first?.second).toBe(0);
      expect(first?.offset).toBe(0);
      expect(second!.toMillis() - first!.toMillis()).toBe(3600000);
      expect(job.waitForCompletion).toBe(true);
      await job.fireOnTick();
      expect(query).toHaveBeenCalledOnce();
      expect(logger.log).toHaveBeenCalledOnce();
    } finally {
      await module.close();
    }
    expect(registry.getCronJobs().size).toBe(0);
  });

  it('skips a second cron invocation while the first check is still running', async () => {
    let finish: (() => void) | undefined;
    query.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const module = await fixture(true);
    try {
      const job = module
        .get(SchedulerRegistry)
        .getCronJob('hourly-health-check');
      const first = job.fireOnTick();
      await job.fireOnTick();
      expect(query).toHaveBeenCalledOnce();
      finish?.();
      await first;
      expect(logger.log).toHaveBeenCalledOnce();
    } finally {
      await module.close();
    }
  });
});
