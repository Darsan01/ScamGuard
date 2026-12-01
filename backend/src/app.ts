import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { AppConfig } from './config/env';
import { openApiSpec } from './config/openapi';
import { ScanRepository } from './services/scan.repository';
import {
  DetectionService,
  ModelSelectionDetectionService,
  RuleBasedDetectionService,
} from './services/detection.service';
import { MlDetectionService } from './services/ml-detection.service';
import { awarenessRouter } from './routes/awareness.routes';
import { healthRouter } from './routes/health.routes';
import { createScanRouter } from './routes/scan.routes';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { requestIdMiddleware } from './middleware/request-id';
import { createSafeRequestLogger } from './middleware/safe-request-logger';

type CreateAppOptions = Pick<
  AppConfig,
  'nodeEnv' | 'corsOrigins' | 'rateLimitWindowMs' | 'rateLimitMax' | 'maxRequestBytes'
> & {
  repository: ScanRepository;
  detectionService?: DetectionService;
  mlServiceUrl?: string;
};

export function createApp(options: CreateAppOptions) {
  const app = express();
  const detectionService = options.detectionService ?? new ModelSelectionDetectionService(
    new RuleBasedDetectionService(),
    new MlDetectionService(options.mlServiceUrl),
  );

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(requestIdMiddleware);
  app.use(createSafeRequestLogger(options.nodeEnv));
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || options.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin is not allowed by CORS'));
    },
  }));
  app.get('/', (_request, response) => {
    response.status(200).json({
      success: true,
      data: {
        applicationName: 'ScamGuard AI',
        apiStatus: 'operational',
        documentationUrl: '/api-docs',
      },
      requestId: response.locals.requestId,
    });
  });
  app.use('/api/v1', rateLimit({
    windowMs: options.rateLimitWindowMs,
    limit: options.nodeEnv === 'test' ? 10000 : options.rateLimitMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        success: false,
        error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests. Please try again later.' },
        requestId: response.locals.requestId,
      });
    },
  }));
  app.use(express.json({ limit: options.maxRequestBytes, strict: true }));

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/scans', createScanRouter(detectionService, options.repository));
  app.use('/api/v1/awareness', awarenessRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
