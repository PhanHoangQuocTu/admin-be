import { AppLogger } from './app-logger.js';
import { RuntimeConfig } from '../../config/runtime-config.js';
import { ConfigService } from '@nestjs/config';
import { parseEnvironment } from '../../config/env.validation.js';

function logger(level = 'info'): AppLogger {
  const env = parseEnvironment({
    DB_USERNAME: 'test',
    DB_PASSWORD: 'private-db-value',
    DB_DATABASE: 'unit_test',
    JWT_ACCESS_SECRET: 'a'.repeat(48),
    JWT_REFRESH_SECRET: 'b'.repeat(48),
    LOG_LEVEL: level,
  });
  return new AppLogger(new RuntimeConfig(new ConfigService({ runtime: env })));
}

describe('structured logging', () => {
  afterEach(() => vi.restoreAllMocks());
  it('redacts nested sensitive fields and configured credentials from messages', () => {
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    logger().log({
      requestId: 'safe-id',
      passwordHash: 'argon-secret',
      nested: { email: 'pii@site.test', authorization: 'Bearer sensitive' },
      description: 'Database refused private-db-value',
      token: 'secret-token',
      cookie: 'secret-cookie',
    });
    const line = String(output.mock.calls[0]?.[0]);
    for (const secret of [
      'argon-secret',
      'pii@site.test',
      'Bearer sensitive',
      'private-db-value',
      'secret-token',
      'secret-cookie',
    ])
      expect(line).not.toContain(secret);
    expect(JSON.parse(line)).toMatchObject({
      level: 'info',
      requestId: 'safe-id',
      passwordHash: '[REDACTED]',
    });
  });
  it('omits Error messages, bearer strings and JWTs; handles circular values', () => {
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const value: Record<string, unknown> = {
      cause: new Error('sensitive-connection'),
      description: 'Bearer hidden eyJabc.def.ghi',
    };
    value.self = value;
    logger().error(value);
    const line = String(output.mock.calls[0]?.[0]);
    expect(line).not.toContain('sensitive-connection');
    expect(line).not.toContain('hidden');
    expect(line).not.toContain('eyJabc');
    expect(line).toContain('[Circular]');
  });
  it('respects log level while retaining errors', () => {
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const instance = logger('error');
    instance.debug('debug');
    instance.log('info');
    instance.warn('warn');
    instance.error('failure');
    expect(output).toHaveBeenCalledTimes(1);
    expect(String(output.mock.calls[0]?.[0])).toContain('failure');
  });
});
