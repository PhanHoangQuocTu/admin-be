import { Injectable, type LoggerService } from '@nestjs/common';
import { RuntimeConfig } from '../../config/runtime-config.js';

@Injectable()
export class AppLogger implements LoggerService {
  constructor(private readonly config: RuntimeConfig) {}

  private sanitize(value: unknown, seen = new WeakSet<object>()): unknown {
    if (typeof value === 'string') {
      let safe = value;
      for (const secret of [
        this.config.env.DB_PASSWORD,
        this.config.env.JWT_ACCESS_SECRET,
        this.config.env.OBSERVE_APP_KEY,
        this.config.env.OBSERVE_APP_SECRET,
      ]) {
        if (secret) safe = safe.split(secret).join('[REDACTED]');
      }
      return safe
        .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
        .replace(
          /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
          '[REDACTED]',
        );
    }
    if (value instanceof Error) return { errorType: value.name };
    if (typeof value !== 'object' || value === null) return value;
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    if (Array.isArray(value))
      return value.map((item) => this.sanitize(item, seen));
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        /password|token|secret|authorization|cookie|email|api.?key|hash/i.test(
          key,
        )
          ? '[REDACTED]'
          : this.sanitize(item, seen),
      ]),
    );
  }

  private write(
    level: 'debug' | 'info' | 'warn' | 'error',
    message: unknown,
    context?: string,
  ): void {
    const levels = ['debug', 'info', 'warn', 'error'];
    if (levels.indexOf(level) < levels.indexOf(this.config.env.LOG_LEVEL))
      return;
    // Callers provide allowlisted fields, never request bodies/headers or Error.message.
    const safe = this.sanitize(message);
    const record =
      typeof safe === 'object' && safe !== null
        ? safe
        : { message: String(safe) };
    process.stdout.write(
      `${JSON.stringify({ ...record, level, timestamp: new Date().toISOString(), service: this.config.env.APP_NAME, context })}\n`,
    );
  }
  log(message: unknown, context?: string): void {
    this.write('info', message, context);
  }
  warn(message: unknown, context?: string): void {
    this.write('warn', message, context);
  }
  error(message: unknown, _trace?: string, context?: string): void {
    this.write('error', message, context);
  }
  debug(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }
  verbose(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }
  fatal(message: unknown, context?: string): void {
    this.write('error', message, context);
  }
}
