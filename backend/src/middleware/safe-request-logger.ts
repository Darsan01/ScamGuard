import { RequestHandler } from 'express';

export function createSafeRequestLogger(environment: string): RequestHandler {
  return (request, response, next) => {
    const startedAt = Date.now();
    response.on('finish', () => {
      if (environment !== 'test') {
        console.info(JSON.stringify({
          requestId: response.locals.requestId,
          method: request.method,
          path: request.path,
          status: response.statusCode,
          durationMs: Date.now() - startedAt,
        }));
      }
    });
    next();
  };
}
