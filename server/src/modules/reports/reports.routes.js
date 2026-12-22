import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { paginationFields } from '../../utils/pagination.js';
import { idParamsSchema, objectIdSchema } from '../../utils/validators.js';
import { getClassAnalytics, getQuizAnalytics } from '../analytics/analytics.service.js';
import { MAX_QUESTIONS } from '../quizzes/quizzes.validation.js';
import {
  getAttemptResult,
  getQuizSummary,
  gradeEssays,
  listResults,
} from './reports.controller.js';

const booleanParam = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

const listResultsQuerySchema = z.strictObject({
  ...paginationFields,
  quizId: objectIdSchema.optional(),
  studentId: objectIdSchema.optional(),
  passed: booleanParam,
  needsGrading: booleanParam,
  q: z.string().trim().max(100).optional(),
});

const quizAnalyticsQuerySchema = z.strictObject({ classId: objectIdSchema.optional() });

/** Strict: totals are always calculated by the server. */
const gradeEssaysBodySchema = z.strictObject({
  grades: z
    .array(
      z.strictObject({
        questionId: objectIdSchema.transform((id) => id.toLowerCase()),
        points: z.number().int('Use a whole number.').min(0),
        comment: z.string().trim().max(2000).default(''),
      }),
    )
    .min(1)
    .max(MAX_QUESTIONS)
    .refine(
      (grades) => new Set(grades.map(({ questionId }) => questionId)).size === grades.length,
      'Each essay can have only one grade.',
    ),
});

/** /teacher: results of the teacher's own quizzes, or of every quiz for an admin */
export function createTeacherReportsRouter(config) {
  const router = Router();
  router.use(authenticate(config), requireRole('teacher', 'admin'));
  router.get('/results', validate({ query: listResultsQuerySchema }), listResults);
  router.post(
    '/results/:id/grades',
    validate({ params: idParamsSchema, body: gradeEssaysBodySchema }),
    gradeEssays,
  );
  router.get('/quizzes/:id/summary', validate({ params: idParamsSchema }), getQuizSummary);
  router.get(
    '/quizzes/:id/analytics',
    validate({ params: idParamsSchema, query: quizAnalyticsQuerySchema }),
    async (req, res) => {
      const { params, query } = req.validated;
      const analytics = await getQuizAnalytics(params.id, query, req.user);
      sendSuccess(res, { data: { analytics } });
    },
  );
  router.get('/classes/:id/analytics', validate({ params: idParamsSchema }), async (req, res) => {
    const analytics = await getClassAnalytics(req.validated.params.id, req.user);
    sendSuccess(res, { data: { analytics } });
  });
  return router;
}

/** /attempts/:id/result, for every role; the service checks who may see it */
export function createAttemptResultRouter(config) {
  const router = Router({ mergeParams: true });
  router.get('/', authenticate(config), validate({ params: idParamsSchema }), getAttemptResult);
  return router;
}
