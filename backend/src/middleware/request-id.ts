import { randomUUID } from 'node:crypto';
import { RequestHandler } from 'express';

export const requestIdMiddleware: RequestHandler = (_request, response, next) => {
  response.locals.requestId = randomUUID();
  response.setHeader('X-Request-Id', response.locals.requestId);
  next();
};
