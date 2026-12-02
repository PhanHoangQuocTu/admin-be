import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './env.schema.js';

@Injectable()
export class RuntimeConfig {
  readonly env: Readonly<Env>;

  constructor(config: ConfigService<{ runtime: Env }, true>) {
    this.env = Object.freeze(config.get('runtime', { infer: true }));
  }
}
