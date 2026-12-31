import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { setupSwagger } from './common/docs/swagger.js';
import { HttpExceptionFilter } from './common/errors/http-exception.filter.js';
import { ValidationException } from './common/errors/validation.exception.js';
import { logRequests } from './common/logging/log-requests.js';
import { MAX_PHOTO_SIZE } from './livestock/animal-photo.js';
import type { Environment } from './config/environment.js';

/** Global configuration, shared by the real application and the e2e tests. */
export function setupApp(app: INestApplication): void {
  const config = app.get<ConfigService<Environment, true>>(ConfigService);

  app.use(logRequests);
  app.use(helmet());
  app.enableCors({
    origin: config.get('WEB_ORIGIN', { infer: true }),
    credentials: true,
  });
  // The photo of an animal is sent as it is, not inside JSON.
  (app as NestExpressApplication).useBodyParser('raw', {
    type: 'image/jpeg',
    limit: MAX_PHOTO_SIZE,
  });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => new ValidationException(errors),
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
  if (config.get('API_DOCS', { infer: true }) === 'on') setupSwagger(app);
}
