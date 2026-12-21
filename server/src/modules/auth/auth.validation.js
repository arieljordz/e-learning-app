import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter a valid email address.'));

/**
 * Length-based policy (NIST SP 800-63B). bcrypt only uses the first 72
 * bytes, so longer inputs are rejected rather than silently truncated.
 */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password must be at most 72 bytes.',
  });

export const loginBodySchema = z.strictObject({
  email: emailSchema,
  // Don't apply the full policy at login: old passwords must still work.
  password: z.string().min(1, 'Password is required.').max(256),
});

export const changePasswordBodySchema = z
  .strictObject({
    currentPassword: z.string().min(1, 'Current password is required.').max(256),
    newPassword: passwordSchema,
  })
  .refine((body) => body.currentPassword !== body.newPassword, {
    message: 'New password must be different from the current password.',
    path: ['newPassword'],
  });
