import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { loadEnvironment } from './env.validation.js';
import { RuntimeConfig } from './runtime-config.js';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      skipProcessEnv: true,
      load: [() => ({ runtime: loadEnvironment() })],
    }),
  ],
  providers: [RuntimeConfig],
  exports: [RuntimeConfig],
})
export class ConfigurationModule {}
