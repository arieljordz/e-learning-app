import { z } from 'zod';
import { CONTENT_STATUSES } from '../../utils/contentStatus.js';
import { paginationFields } from '../../utils/pagination.js';
import { atLeastOneField, objectIdSchema } from '../../utils/validators.js';
import { LESSON_TYPES } from './lesson.model.js';

export const MAX_CONTENT_LENGTH = 200_000;
export const MAX_CLASSES = 50;

const fields = {
  title: z.string().trim().min(1, 'Required.').max(150),
  description: z.string().trim().max(500),
  content: z.string().max(MAX_CONTENT_LENGTH, 'The lesson is too long.'),
  type: z.enum(LESSON_TYPES),
  category: z.string().trim().max(60),
  subjectId: objectIdSchema,
  classIds: z
    .array(objectIdSchema)
    .max(MAX_CLASSES, `Choose at most ${MAX_CLASSES} classes.`)
    .transform((ids) => [...new Set(ids.map((id) => id.toLowerCase()))]),
};

/** Strict: owner, status, and publishedAt are never accepted from the client. */
export const createLessonBodySchema = z.strictObject({
  title: fields.title,
  description: fields.description.default(''),
  content: fields.content.default(''),
  type: fields.type.default('lesson'),
  category: fields.category.default(''),
  subjectId: fields.subjectId,
  classIds: fields.classIds.default([]),
});

export const updateLessonBodySchema = z
  .strictObject(fields)
  .partial()
  .refine(...atLeastOneField);

export const listLessonsQuerySchema = z.strictObject({
  ...paginationFields,
  q: z.string().trim().max(100).optional(),
  subjectId: objectIdSchema.optional(),
  teacherId: objectIdSchema.optional(),
  type: z.enum(LESSON_TYPES).optional(),
  status: z.enum(CONTENT_STATUSES).optional(),
  sort: z
    .enum(['updatedAt', '-updatedAt', 'publishedAt', '-publishedAt', 'title', '-title'])
    .default('-updatedAt'),
});
