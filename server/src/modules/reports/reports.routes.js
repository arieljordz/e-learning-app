import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { paginationFields } from '../../utils/pagination.js';
import { idParamsSchema, objectIdSchema } from '../../utils/validators.js';
import { getAttemptResult, getQuizSummary, listResults } from './reports.controller.js';

const listResultsQuerySchema = z.strictObject({
  ...paginationFields,
  quizId: objectIdSchema.optional(),
  studentId: objectIdSchema.optional(),
  passed: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  q: z.string().trim().max(100).optional(),
});

/** /teacher: results of the teacher's own quizzes, or of every quiz for an admin */
export function createTeacherReportsRouter(config) {
  const router = Router();
  router.use(authenticate(config), requireRole('teacher', 'admin'));
  router.get('/results', validate({ query: listResultsQuerySchema }), listResults);
  router.get('/quizzes/:id/summary', validate({ params: idParamsSchema }), getQuizSummary);
  return router;
}

/** /attempts/:id/result, for every role; the service checks who may see it */
export function createAttemptResultRouter(config) {
  const router = Router({ mergeParams: true });
  router.get('/', authenticate(config), validate({ params: idParamsSchema }), getAttemptResult);
  return router;
}
