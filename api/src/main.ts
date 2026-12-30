import { ConsoleLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp } from './app.setup.js';
import type { Environment } from './config/environment.js';

// The first lines wait for the logger, whose format is a setting.
const app = await NestFactory.create(AppModule, { bufferLogs: true });
const config = app.get<ConfigService<Environment, true>>(ConfigService);
app.useLogger(
  new ConsoleLogger({
    json: config.get('LOG_FORMAT', { infer: true }) === 'json',
  }),
);
setupApp(app);
await app.listen(config.get('API_PORT', { infer: true }));
