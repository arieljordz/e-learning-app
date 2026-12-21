import { z } from 'zod';
import { paginationFields } from '../../utils/pagination.js';
import { emailSchema, passwordSchema } from '../auth/auth.validation.js';
import { ROLES } from './user.model.js';

const nameSchema = z.string().trim().min(1, 'Required.').max(60);

const atLeastOneField = (body) => Object.keys(body).length > 0;
const atLeastOneMessage = { message: 'Provide at least one field to update.' };

/** Admin creates an account with a temporary password (P-01). */
export const createUserBodySchema = z.strictObject({
  firstName: nameSchema,
  lastName: nameSchema,
  email: emailSchema,
  role: z.enum(ROLES),
  password: passwordSchema,
});

/** Admin edits another account. Status and password have dedicated endpoints. */
export const adminUpdateUserBodySchema = z
  .strictObject({
    firstName: nameSchema.optional(),
    lastName: nameSchema.optional(),
    email: emailSchema.optional(),
    role: z.enum(ROLES).optional(),
  })
  .refine(atLeastOneField, atLeastOneMessage);

/**
 * Self-service profile edit. Strict: role, email, isActive, etc. are
 * rejected with 400, so users can never escalate their own privileges.
 */
export const updateProfileBodySchema = z
  .strictObject({
    firstName: nameSchema.optional(),
    lastName: nameSchema.optional(),
  })
  .refine(atLeastOneField, atLeastOneMessage);

export const updateStatusBodySchema = z.strictObject({ isActive: z.boolean() });

export const resetPasswordBodySchema = z.strictObject({ password: passwordSchema });

export const SORT_FIELDS = Object.freeze([
  'createdAt',
  '-createdAt',
  'lastName',
  '-lastName',
  'email',
  '-email',
  'lastLoginAt',
  '-lastLoginAt',
]);

export const listUsersQuerySchema = z.strictObject({
  ...paginationFields,
  q: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  sort: z.enum(SORT_FIELDS).default('-createdAt'),
});
