import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { paginationFields } from '../../utils/pagination.js';
import { idParamsSchema } from '../../utils/validators.js';
import { getById, list } from './certificates.controller.js';

/** /certificates: read-only; earned by passing, never created through the API */
export function createCertificatesRouter(config) {
  const router = Router();
  router.use(authenticate(config));
  router.get(
    '/',
    requireRole('student'),
    validate({ query: z.strictObject(paginationFields) }),
    list,
  );
  // The service checks who may see it.
  router.get('/:id', validate({ params: idParamsSchema }), getById);
  return router;
}
