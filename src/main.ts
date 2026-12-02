import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { configureApp } from './bootstrap.js';
import { RuntimeConfig } from './config/runtime-config.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    bodyParser: false,
    abortOnError: false,
    logger: false,
  });
  try {
    configureApp(app);
    const config = app.get(RuntimeConfig).env;
    await app.listen(config.APP_PORT, config.APP_HOST);
  } catch (error) {
    await app.close();
    throw error;
  }
}
try {
  await bootstrap();
} catch {
  process.stderr.write(
    'Application startup failed; check configuration and dependency availability.\n',
  );
  process.exitCode = 1;
}
