import { z } from 'zod';

/**
 * Client-side form validation, mirroring the API rules for fast feedback.
 * The API remains the authority and validates everything again.
 */
export const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .refine((value) => new TextEncoder().encode(value).length <= 72, {
    message: 'Password must be at most 72 bytes.',
  });

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email is required.')
    .pipe(z.email('Enter a valid email address.')),
  password: z.string().min(1, 'Password is required.'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: passwordRule,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: 'New password must be different from the current password.',
    path: ['newPassword'],
  });

const name = z.string().trim().min(1, 'Required.').max(60, 'At most 60 characters.');

export const profileSchema = z.object({ firstName: name, lastName: name });

export const userFormSchema = z.object({
  firstName: name,
  lastName: name,
  email: z.string().trim().pipe(z.email('Enter a valid email address.')),
  role: z.enum(['admin', 'teacher', 'student']),
});

export const newStudentSchema = userFormSchema.omit({ role: true });

export const createUserSchema = userFormSchema.extend({ password: passwordRule });
