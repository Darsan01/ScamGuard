import { Router } from 'express';
import { awarenessController } from '../controllers/scan.controller';

export const awarenessRouter = Router();

awarenessRouter.get('/', awarenessController);
