import { Router } from 'express';

export const healthRouter = Router();

healthRouter.get('/', (_request, response) => {
  response.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'scamguard-backend',
      timestamp: new Date().toISOString(),
    },
    requestId: response.locals.requestId,
  });
});
