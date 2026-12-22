import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../../utils/validators.js';
import { changeStatus, create, getById, list, update } from './lessons.controller.js';
import {
  createLessonBodySchema,
  listLessonsQuerySchema,
  updateLessonBodySchema,
} from './lessons.validation.js';

export function createLessonsRouter(config) {
  const router = Router();
  const staffOnly = requireRole('teacher', 'admin');
  const byId = validate({ params: idParamsSchema });

  router.use(authenticate(config));

  router.get('/', validate({ query: listLessonsQuerySchema }), list);
  router.post('/', staffOnly, validate({ body: createLessonBodySchema }), create);
  router.get('/:id', byId, getById);
  router.patch(
    '/:id',
    staffOnly,
    validate({ params: idParamsSchema, body: updateLessonBodySchema }),
    update,
  );
  router.delete('/:id', staffOnly, byId, changeStatus('archive', 'Lesson archived.'));
  router.post('/:id/publish', staffOnly, byId, changeStatus('publish', 'Lesson published.'));
  router.post('/:id/unpublish', staffOnly, byId, changeStatus('unpublish', 'Lesson unpublished.'));
  router.post('/:id/restore', staffOnly, byId, changeStatus('restore', 'Lesson restored.'));

  return router;
}
