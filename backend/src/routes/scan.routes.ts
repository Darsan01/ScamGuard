import { Router } from 'express';
import {
  createAnalyseScanController,
  disabledHistoryController,
} from '../controllers/scan.controller';
import { DetectionService } from '../services/detection.service';
import { ScanRepository } from '../services/scan.repository';

export function createScanRouter(
  detectionService: DetectionService,
  repository: ScanRepository
): Router {
  const router = Router();
  router.post('/analyse', createAnalyseScanController(detectionService, repository));
  router.get('/', disabledHistoryController);
  router.get('/:id', disabledHistoryController);
  router.delete('/', disabledHistoryController);
  router.delete('/:id', disabledHistoryController);
  return router;
}
