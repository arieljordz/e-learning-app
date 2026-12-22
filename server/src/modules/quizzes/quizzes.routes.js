import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../../utils/validators.js';
import {
  changeStatus,
  create,
  getById,
  list,
  listForLesson,
  update,
} from './quizzes.controller.js';
import {
  createQuizBodySchema,
  lessonIdParamsSchema,
  listQuizzesQuerySchema,
  updateQuizBodySchema,
} from './quizzes.validation.js';

const staffOnly = requireRole('teacher', 'admin');

/** /quizzes */
export function createQuizzesRouter(config) {
  const router = Router();
  const byId = validate({ params: idParamsSchema });

  router.use(authenticate(config));

  // Students reach quizzes through their lesson, so the full list is for staff.
  router.get('/', staffOnly, validate({ query: listQuizzesQuerySchema }), list);
  router.get('/:id', byId, getById);
  router.patch(
    '/:id',
    staffOnly,
    validate({ params: idParamsSchema, body: updateQuizBodySchema }),
    update,
  );
  router.delete('/:id', staffOnly, byId, changeStatus('archive', 'Quiz archived.'));
  router.post('/:id/publish', staffOnly, byId, changeStatus('publish', 'Quiz published.'));
  router.post('/:id/unpublish', staffOnly, byId, changeStatus('unpublish', 'Quiz unpublished.'));
  router.post('/:id/restore', staffOnly, byId, changeStatus('restore', 'Quiz restored.'));

  return router;
}

/** /lessons/:lessonId/quizzes */
export function createLessonQuizzesRouter(config) {
  const router = Router({ mergeParams: true });

  router.use(authenticate(config));

  router.get(
    '/',
    validate({ params: lessonIdParamsSchema, query: listQuizzesQuerySchema }),
    listForLesson,
  );
  router.post(
    '/',
    staffOnly,
    validate({ params: lessonIdParamsSchema, body: createQuizBodySchema }),
    create,
  );

  return router;
}
