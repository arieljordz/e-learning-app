import { z } from 'zod';
import { paginationFields } from '../../utils/pagination.js';
import { atLeastOneField, objectIdSchema } from '../../utils/validators.js';
import { emailSchema } from '../auth/auth.validation.js';
import { nameSchema as personNameSchema } from '../users/users.validation.js';

const nameSchema = z.string().trim().min(1, 'Required.').max(80);
const sectionSchema = z.string().trim().max(40);
const searchSchema = z.string().trim().max(100).optional();

/** Strict: the teacher is always the one signed in, and students have their own endpoints. */
export const createClassBodySchema = z.strictObject({
  name: nameSchema,
  section: sectionSchema.default(''),
  hasLeaderboard: z.boolean().default(false),
});

export const updateClassBodySchema = z
  .strictObject({ name: nameSchema, section: sectionSchema, hasLeaderboard: z.boolean() })
  .partial()
  .refine(...atLeastOneField);

export const listClassesQuerySchema = z.strictObject({
  ...paginationFields,
  q: searchSchema,
  teacherId: objectIdSchema.optional(),
  // Staff only; students always get active classes.
  status: z.enum(['active', 'archived']).default('active'),
});

export const listCandidatesQuerySchema = z.strictObject({ ...paginationFields, q: searchSchema });

export const addStudentsBodySchema = z.strictObject({
  studentIds: z.array(objectIdSchema).min(1, 'Choose at least one student.').max(100),
});

/** Strict: the role is always student, and the server generates the password. */
export const createStudentBodySchema = z.strictObject({
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: emailSchema,
});

export const classStudentParamsSchema = z.strictObject({
  id: objectIdSchema,
  studentId: objectIdSchema,
});
