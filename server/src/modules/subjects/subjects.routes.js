import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../../utils/validators.js';
import { archive, create, getById, list, restore, update } from './subjects.controller.js';
import {
  createSubjectBodySchema,
  listSubjectsQuerySchema,
  updateSubjectBodySchema,
} from './subjects.validation.js';

export function createSubjectsRouter(config) {
  const router = Router();
  const staffOnly = requireRole('teacher', 'admin');
  const byId = validate({ params: idParamsSchema });

  router.use(authenticate(config));

  router.get('/', validate({ query: listSubjectsQuerySchema }), list);
  router.post('/', staffOnly, validate({ body: createSubjectBodySchema }), create);
  router.get('/:id', byId, getById);
  router.patch(
    '/:id',
    staffOnly,
    validate({ params: idParamsSchema, body: updateSubjectBodySchema }),
    update,
  );
  router.delete('/:id', staffOnly, byId, archive);
  router.post('/:id/restore', staffOnly, byId, restore);

  return router;
}
