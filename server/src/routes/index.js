import { Router } from 'express';
import { healthRouter } from '../modules/health/health.routes.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createUsersRouter } from '../modules/users/users.routes.js';
import { createAuditRouter } from '../modules/audit/audit.routes.js';

/**
 * Version 1 API router, mounted at /api/v1. Routers are built per app
 * instance so each gets its own config and rate-limit state.
 */
export function createApiV1Router(config) {
  const router = Router();

  router.use('/health', healthRouter);
  router.use('/auth', createAuthRouter(config));
  router.use('/users', createUsersRouter(config));
  router.use('/audit-logs', createAuditRouter(config));

  return router;
}
