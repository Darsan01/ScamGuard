import { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from './app-error';

export const notFoundHandler: RequestHandler = (request, response) => {
  response.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `No route found for ${request.method} ${request.path}.`,
    },
    requestId: response.locals.requestId,
  });
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    response.status(error.statusCode).json({
      success: false,
      error: { code: error.code, message: error.message },
      requestId: response.locals.requestId,
    });
    return;
  }

  if (isBodyParserError(error, 'entity.too.large')) {
    response.status(413).json({
      success: false,
      error: { code: 'REQUEST_TOO_LARGE', message: 'Request body exceeds the allowed size.' },
      requestId: response.locals.requestId,
    });
    return;
  }

  if (isBodyParserError(error, 'entity.parse.failed')) {
    response.status(400).json({
      success: false,
      error: { code: 'INVALID_JSON', message: 'Request body must contain valid JSON.' },
      requestId: response.locals.requestId,
    });
    return;
  }

  if (error instanceof Error && error.message === 'Origin is not allowed by CORS') {
    response.status(403).json({
      success: false,
      error: { code: 'CORS_ORIGIN_DENIED', message: 'Request origin is not allowed.' },
      requestId: response.locals.requestId,
    });
    return;
  }

  console.error(JSON.stringify({
    requestId: response.locals.requestId,
    errorName: error instanceof Error ? error.name : 'UnknownError',
  }));
  response.status(500).json({
    success: false,
    error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected server error occurred.' },
    requestId: response.locals.requestId,
  });
};

function isBodyParserError(error: unknown, expectedType: string): boolean {
  return typeof error === 'object'
    && error !== null
    && 'type' in error
    && error.type === expectedType;
}
