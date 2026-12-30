import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ErrorResponseDto } from './error-response.dto.js';

type ErrorBody = Pick<ErrorResponseDto, 'code' | 'message' | 'fields'>;

/** Gives every error of the API the same shape, and never leaks internal details. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const statusCode = getStatus(exception);
    // originalUrl keeps the /api prefix; the query string may hold private values.
    const path = request.originalUrl.split('?')[0];

    if (statusCode >= 500) {
      this.logger.error(
        `${request.method} ${path} answered ${statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    // The response has already started (a stream, for example): it cannot be replaced.
    if (response.headersSent) {
      response.end();
      return;
    }

    const body: ErrorResponseDto = {
      statusCode,
      ...getBody(exception, statusCode),
      path,
      timestamp: new Date().toISOString(),
    };
    response.status(statusCode).json(body);
  }
}

function getStatus(exception: unknown): number {
  if (exception instanceof HttpException) return exception.getStatus();
  // Express middleware (JSON parsing, body size) throws plain errors that carry a 4xx status.
  if (exception instanceof Error && 'status' in exception) {
    const { status } = exception;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return status;
    }
  }
  return HttpStatus.INTERNAL_SERVER_ERROR;
}

function getBody(exception: unknown, statusCode: number): ErrorBody {
  const code = HttpStatus[statusCode] ?? 'HTTP_ERROR';
  if (!(exception instanceof HttpException)) {
    return {
      code,
      message: statusCode >= 500 ? 'Internal server error' : 'Bad request',
    };
  }

  const payload = exception.getResponse();
  if (typeof payload === 'string') return { code, message: payload };

  const { code: ownCode, message, fields } = payload as Partial<ErrorBody>;
  return {
    code: ownCode ?? code,
    message: message ?? exception.message,
    ...(fields && { fields }),
  };
}
