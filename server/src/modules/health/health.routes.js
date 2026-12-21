import { Router } from 'express';
import { getLiveness, getReadiness } from './health.controller.js';

export const healthRouter = Router();

healthRouter.get('/', getReadiness);
healthRouter.get('/live', getLiveness);
