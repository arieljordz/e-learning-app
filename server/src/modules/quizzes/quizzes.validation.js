import { z } from 'zod';
import { CONTENT_STATUSES } from '../../utils/contentStatus.js';
import { paginationFields } from '../../utils/pagination.js';
import { atLeastOneField, objectIdSchema } from '../../utils/validators.js';
import { MAX_ANSWER_LENGTH, normalizeTextAnswer } from './textAnswer.js';

export const MAX_QUESTIONS = 100;

const requiredText = (max) => z.string().trim().min(1, 'Required.').max(max);

const questionFields = {
  // Present for questions already in the quiz, so their ids stay stable.
  id: objectIdSchema.optional(),
  prompt: requiredText(1000),
  points: z.number().int('Use a whole number.').min(1).max(100),
  explanation: z.string().trim().max(1000).default(''),
};

const optionSchema = z.strictObject({
  id: z.string().regex(/^[\w-]{1,36}$/, 'Invalid option id.'),
  text: requiredText(300),
});

const multipleChoiceSchema = z
  .strictObject({
    ...questionFields,
    type: z.literal('multiple_choice'),
    options: z.array(optionSchema).min(2, 'Add at least two options.').max(6),
    correctOptionId: z.string(),
  })
  .superRefine(({ options, correctOptionId }, ctx) => {
    const ids = new Set();
    const texts = new Set();
    options.forEach((option, index) => {
      const text = option.text.toLowerCase();
      if (ids.has(option.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['options', index, 'id'],
          message: 'Duplicate option id.',
        });
      }
      if (texts.has(text)) {
        ctx.addIssue({
          code: 'custom',
          path: ['options', index, 'text'],
          message: 'Each option must be different.',
        });
      }
      ids.add(option.id);
      texts.add(text);
    });
    if (!ids.has(correctOptionId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['correctOptionId'],
        message: 'Choose the correct answer.',
      });
    }
  });

const TRUE_FALSE_OPTIONS = Object.freeze([
  { id: 'true', text: 'True' },
  { id: 'false', text: 'False' },
]);

/** The two options are fixed by the server; clients only pick the correct one. */
const trueFalseSchema = z
  .strictObject({
    ...questionFields,
    type: z.literal('true_false'),
    correctOptionId: z.enum(['true', 'false'], 'Choose the correct answer.'),
  })
  .transform((question) => ({
    ...question,
    options: TRUE_FALSE_OPTIONS.map((option) => ({ ...option })),
  }));

const fillBlankSchema = z.strictObject({
  ...questionFields,
  type: z.literal('fill_blank'),
  acceptedAnswers: z
    .array(requiredText(MAX_ANSWER_LENGTH))
    .min(1, 'Add at least one accepted answer.')
    .max(10)
    .superRefine((answers, ctx) => {
      const seen = new Set();
      answers.forEach((answer, index) => {
        const text = normalizeTextAnswer(answer);
        if (seen.has(text)) {
          ctx.addIssue({
            code: 'custom',
            path: [index],
            message: 'Each accepted answer must be different.',
          });
        }
        seen.add(text);
      });
    }),
});

const essaySchema = z.strictObject({ ...questionFields, type: z.literal('essay') });

export const questionsSchema = (max) =>
  z
    .array(
      z.discriminatedUnion('type', [
        multipleChoiceSchema,
        trueFalseSchema,
        fillBlankSchema,
        essaySchema,
      ]),
    )
    .max(max)
    .refine((questions) => {
      const ids = questions.map((question) => question.id).filter(Boolean);
      return new Set(ids).size === ids.length;
    }, 'Each question can appear only once.');

const fields = {
  title: requiredText(150),
  instructions: z.string().trim().max(2000),
  durationSeconds: z.number().int().min(30, 'At least 30 seconds.').max(14_400, 'At most 4 hours.'),
  passingScorePercent: z.number().int().min(0).max(100),
  maxAttempts: z.number().int().min(1).max(20),
  showAnswersAfterSubmit: z.boolean(),
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
  awardsCertificate: z.boolean(),
  questionsPerAttempt: z.number().int().min(1).max(MAX_QUESTIONS).nullable(),
  questions: questionsSchema(MAX_QUESTIONS),
};

/** Strict: lesson, owner, status, and totals are never accepted in the body. */
export const createQuizBodySchema = z.strictObject({
  ...fields,
  instructions: fields.instructions.default(''),
  passingScorePercent: fields.passingScorePercent.default(60),
  maxAttempts: fields.maxAttempts.default(1),
  showAnswersAfterSubmit: fields.showAnswersAfterSubmit.default(false),
  shuffleQuestions: fields.shuffleQuestions.default(false),
  shuffleOptions: fields.shuffleOptions.default(false),
  awardsCertificate: fields.awardsCertificate.default(false),
  questionsPerAttempt: fields.questionsPerAttempt.default(null),
  questions: fields.questions.default([]),
});

/** `questions`, when present, replaces the whole ordered list. */
export const updateQuizBodySchema = z
  .strictObject(fields)
  .partial()
  .refine(...atLeastOneField);

export const lessonIdParamsSchema = z.strictObject({ lessonId: objectIdSchema });

export const listQuizzesQuerySchema = z.strictObject({
  ...paginationFields,
  q: z.string().trim().max(100).optional(),
  status: z.enum(CONTENT_STATUSES).optional(),
});
