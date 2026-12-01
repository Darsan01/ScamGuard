import { RequestHandler } from 'express';
import { DetectionService } from '../services/detection.service';
import { ScanRepository } from '../services/scan.repository';
import { analyseScanSchema } from '../validators/scan.validator';

export function createAnalyseScanController(
  detectionService: DetectionService,
  repository: ScanRepository
): RequestHandler {
  return async (request, response) => {
    const parsed = analyseScanSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed.',
          details: parsed.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        },
        requestId: response.locals.requestId,
      });
      return;
    }

    const result = await detectionService.analyse(parsed.data);
    await repository.save({ ...result, contentType: parsed.data.contentType });
    response.status(200).json({ success: true, data: result, requestId: response.locals.requestId });
  };
}

export const disabledHistoryController: RequestHandler = (_request, response) => {
  response.status(501).json({
    success: false,
    error: {
      code: 'HISTORY_AUTH_REQUIRED',
      message: 'Scan history is unavailable until authentication and ownership checks are implemented.',
    },
    requestId: response.locals.requestId,
  });
};

export const awarenessController: RequestHandler = (_request, response) => {
  response.status(200).json({
    success: true,
    data: {
      items: [
        {
          id: 'verify-independently',
          title: 'Verify unexpected requests independently',
          summary: 'Use an independently sourced official website or contact method instead of details in an unsolicited message.',
          source: 'https://www.ncsc.gov.uk/collection/phishing-scams',
          sourceName: 'National Cyber Security Centre',
        },
        {
          id: 'report-suspicious',
          title: 'Report suspected scams',
          summary: 'Use official UK reporting guidance to decide where and how to report a suspected scam.',
          source: 'https://www.gov.uk/report-scam',
          sourceName: 'GOV.UK',
        },
      ],
      sourcesReviewedAt: '2026-12-01',
    },
    requestId: response.locals.requestId,
  });
};
