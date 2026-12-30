import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('Request');

/**
 * One line per answer: method, path, status and duration. Never the body, the
 * headers or the query string, which hold passwords, tokens and e-mails.
 */
export function logRequests(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const start = performance.now();
  const path = request.originalUrl.split('?')[0];
  response.on('finish', () => {
    // Docker asks for the health every 10 seconds: only a failure is worth a line.
    if (path === '/api/health' && response.statusCode < 400) return;
    const duration = Math.round(performance.now() - start);
    logger.log(
      `${request.method} ${path} ${response.statusCode} ${duration}ms`,
    );
  });
  next();
}
