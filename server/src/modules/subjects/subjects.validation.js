import { z } from 'zod';
import { paginationFields } from '../../utils/pagination.js';
import { atLeastOneField } from '../../utils/validators.js';

const nameSchema = z.string().trim().min(1, 'Required.').max(80);
const descriptionSchema = z.string().trim().max(500);

export const createSubjectBodySchema = z.strictObject({
  name: nameSchema,
  description: descriptionSchema.default(''),
});

export const updateSubjectBodySchema = z
  .strictObject({
    name: nameSchema.optional(),
    description: descriptionSchema.optional(),
  })
  .refine(...atLeastOneField);

export const listSubjectsQuerySchema = z.strictObject({
  ...paginationFields,
  q: z.string().trim().max(100).optional(),
  // Staff only; students always get active subjects.
  status: z.enum(['active', 'archived']).default('active'),
});
