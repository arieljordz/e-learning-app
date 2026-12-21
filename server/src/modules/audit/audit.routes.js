import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { paginationFields } from '../../utils/pagination.js';
import { objectIdSchema } from '../../utils/validators.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { AUDIT_ACTIONS } from './auditLog.model.js';
import { listAuditLogs } from './audit.service.js';

const listQuerySchema = z.strictObject({
  ...paginationFields,
  action: z.enum(AUDIT_ACTIONS).optional(),
  actorId: objectIdSchema.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export function createAuditRouter(config) {
  const router = Router();

  router.get(
    '/',
    authenticate(config),
    requireRole('admin'),
    validate({ query: listQuerySchema }),
    async (req, res) => {
      const page = await listAuditLogs(req.validated.query);
      sendSuccess(res, { data: page });
    },
  );

  return router;
}
