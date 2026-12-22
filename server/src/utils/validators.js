import { z } from 'zod';

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id.');

export const idParamsSchema = z.strictObject({ id: objectIdSchema });

/** Escape user input for safe use inside a RegExp (prevents ReDoS / regex injection). */
export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Arguments for `.refine()` on PATCH bodies: reject an empty update. */
export const atLeastOneField = [
  (body) => Object.keys(body).length > 0,
  { message: 'Provide at least one field to update.' },
];
