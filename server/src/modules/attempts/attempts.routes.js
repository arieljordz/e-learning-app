import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { paginationFields } from '../../utils/pagination.js';
import { idParamsSchema, objectIdSchema } from '../../utils/validators.js';
import { MAX_QUESTIONS } from '../quizzes/quizzes.validation.js';
import { MAX_ESSAY_LENGTH } from '../quizzes/textAnswer.js';
import { ATTEMPT_STATUSES } from './attempt.model.js';
import { MAX_EXTRA_ATTEMPTS } from './attemptAllowance.model.js';
import {
  getAttemptLimit,
  getById,
  list,
  saveAnswers,
  setExtraAttempts,
  start,
  submit,
} from './attempts.controller.js';

const quizIdParamsSchema = z.strictObject({ quizId: objectIdSchema });

const quizStudentParamsSchema = z.strictObject({
  quizId: objectIdSchema,
  studentId: objectIdSchema.transform((id) => id.toLowerCase()),
});

const extraAttemptsBodySchema = z.strictObject({
  extraAttempts: z.number().int().min(0).max(MAX_EXTRA_ATTEMPTS),
});

const listAttemptsQuerySchema = z.strictObject({
  ...paginationFields,
  quizId: objectIdSchema.optional(),
  // 'finished' means submitted or expired.
  status: z.enum([...ATTEMPT_STATUSES, 'finished']).optional(),
});

/** Strict: scores, correctness, and times are rejected. */
const saveAnswersBodySchema = z.strictObject({
  answers: z
    .array(
      z
        .strictObject({
          // Lowercase, to match stored ids.
          questionId: objectIdSchema.transform((id) => id.toLowerCase()),
          selectedOptionId: z.string().min(1).max(36).optional(),
          // Empty when the student clears the field.
          // The service applies the shorter limit of fill-in-the-blank questions.
          text: z.string().max(MAX_ESSAY_LENGTH).optional(),
          clientSeq: z.number().int().positive(),
        })
        .refine(
          ({ selectedOptionId, text }) => (selectedOptionId === undefined) !== (text === undefined),
          'Send either selectedOptionId or text.',
        ),
    )
    .min(1)
    .max(MAX_QUESTIONS),
});

/** /attempts: a student's own attempts */
export function createAttemptsRouter(config) {
  const router = Router();
  router.use(authenticate(config), requireRole('student'));
  router.get('/', validate({ query: listAttemptsQuerySchema }), list);
  router.get('/:id', validate({ params: idParamsSchema }), getById);
  router.put(
    '/:id/answers',
    validate({ params: idParamsSchema, body: saveAnswersBodySchema }),
    saveAnswers,
  );
  router.post('/:id/submit', validate({ params: idParamsSchema }), submit);
  return router;
}

/** /quizzes/:quizId/attempts */
export function createQuizAttemptsRouter(config) {
  const router = Router({ mergeParams: true });
  router.use(authenticate(config), requireRole('student'));
  router.post('/', validate({ params: quizIdParamsSchema }), start);
  return router;
}

/** /teacher/quizzes/:quizId/students/:studentId/attempts: one student's limit */
export function createAttemptLimitRouter(config) {
  const router = Router({ mergeParams: true });
  router.use(authenticate(config), requireRole('teacher', 'admin'));
  router.get('/', validate({ params: quizStudentParamsSchema }), getAttemptLimit);
  router.put(
    '/',
    validate({ params: quizStudentParamsSchema, body: extraAttemptsBodySchema }),
    setExtraAttempts,
  );
  return router;
}
