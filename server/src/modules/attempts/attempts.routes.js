import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { paginationFields } from '../../utils/pagination.js';
import { idParamsSchema, objectIdSchema } from '../../utils/validators.js';
import { ATTEMPT_STATUSES } from './attempt.model.js';
import { getById, list, start } from './attempts.controller.js';

const quizIdParamsSchema = z.strictObject({ quizId: objectIdSchema });

const listAttemptsQuerySchema = z.strictObject({
  ...paginationFields,
  quizId: objectIdSchema.optional(),
  status: z.enum(ATTEMPT_STATUSES).optional(),
});

/** /attempts: a student's own attempts */
export function createAttemptsRouter(config) {
  const router = Router();
  router.use(authenticate(config), requireRole('student'));
  router.get('/', validate({ query: listAttemptsQuerySchema }), list);
  router.get('/:id', validate({ params: idParamsSchema }), getById);
  return router;
}

/** /quizzes/:quizId/attempts */
export function createQuizAttemptsRouter(config) {
  const router = Router({ mergeParams: true });
  router.use(authenticate(config), requireRole('student'));
  router.post('/', validate({ params: quizIdParamsSchema }), start);
  return router;
}
