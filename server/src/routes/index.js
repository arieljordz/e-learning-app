import { Router } from 'express';
import { healthRouter } from '../modules/health/health.routes.js';

/** Version 1 API router, mounted at /api/v1. Feature modules register here. */
export const apiV1Router = Router();

apiV1Router.use('/health', healthRouter);
