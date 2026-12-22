import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { paginationFields } from '../../utils/pagination.js';
import { atLeastOneField, idParamsSchema } from '../../utils/validators.js';
import { questionsSchema } from '../quizzes/quizzes.validation.js';
import * as controller from './questionBanks.controller.js';

const MAX_BANK_QUESTIONS = 300;

const fields = {
  title: z.string().trim().min(1, 'Required.').max(150),
  description: z.string().trim().max(500),
  questions: questionsSchema(MAX_BANK_QUESTIONS),
};

const createBodySchema = z.strictObject({
  ...fields,
  description: fields.description.default(''),
  questions: fields.questions.default([]),
});

/** `questions`, when present, replaces the whole ordered list. */
const updateBodySchema = z
  .strictObject(fields)
  .partial()
  .refine(...atLeastOneField);

const listQuerySchema = z.strictObject({
  ...paginationFields,
  q: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'archived']).default('active'),
});

/** /question-banks: staff only, because every response can hold answer keys */
export function createQuestionBanksRouter(config) {
  const router = Router();
  const params = idParamsSchema;
  const byId = validate({ params });

  router.use(authenticate(config), requireRole('teacher', 'admin'));
  router.get('/', validate({ query: listQuerySchema }), controller.list);
  router.post('/', validate({ body: createBodySchema }), controller.create);
  router.get('/:id', byId, controller.getById);
  router.patch('/:id', validate({ params, body: updateBodySchema }), controller.update);
  router.delete('/:id', byId, controller.setArchived(true));
  router.post('/:id/restore', byId, controller.setArchived(false));
  return router;
}
