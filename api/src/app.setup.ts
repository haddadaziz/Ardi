import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { ErrorResponseDto } from './common/errors/error-response.dto.js';
import { HttpExceptionFilter } from './common/errors/http-exception.filter.js';
import { ValidationException } from './common/errors/validation.exception.js';
import { logRequests } from './common/logging/log-requests.js';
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

function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Ardi API')
    .setDescription(
      "API de pilotage d'exploitations et de coopératives agricoles",
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    'api/docs',
    app,
    () =>
      SwaggerModule.createDocument(app, config, {
        extraModels: [ErrorResponseDto],
      }),
    { customSiteTitle: 'Ardi API' },
  );
}
