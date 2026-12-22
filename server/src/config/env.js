import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => (value === undefined ? undefined : value === 'true'));

/** An optional text setting; an empty value counts as not set. */
const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const CLOUDINARY_KEYS = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];

/**
 * Environment schema. All configuration comes from environment variables
 * (see .env.example). The process fails fast on invalid configuration.
 */
const envFields = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z
    .string()
    .trim()
    .regex(/^mongodb(\+srv)?:\/\//, 'MONGODB_URI must start with mongodb:// or mongodb+srv://'),
  // Comma-separated list of allowed browser origins for CORS.
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // Number of reverse-proxy hops to trust (Render = 1).
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  // Failed login attempts allowed per IP per RATE_LIMIT_WINDOW_MS.
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  JSON_BODY_LIMIT: z.string().default('100kb'),
  // Header in which the hosting platform reports the visitor's address. Set it only
  // where visitors can't send the header themselves.
  CLIENT_IP_HEADER: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'CLIENT_IP_HEADER must be a header name')
    .optional(),

  // --- Authentication ---
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters (use a random value)'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  // Defaults to true in production. Browsers accept Secure cookies on http://localhost.
  COOKIE_SECURE: booleanString,
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

  // --- Lesson images. Without these, everything works except uploading. ---
  // 'none' turns uploading off, also when the Cloudinary values are set.
  STORAGE_PROVIDER: optionalText.pipe(z.enum(['cloudinary', 'none']).default('cloudinary')),
  CLOUDINARY_CLOUD_NAME: optionalText,
  CLOUDINARY_API_KEY: optionalText,
  CLOUDINARY_API_SECRET: optionalText,
  // Where new images go. Changing it doesn't move or break images already uploaded.
  CLOUDINARY_FOLDER: optionalText.pipe(
    z
      .string()
      .max(100)
      .regex(
        /^[\w-]+(\/[\w-]+)*$/,
        'Use letters, digits, - and _, with / between folders, such as school/lessons.',
      )
      .default('lessons'),
  ),
});

/** Settings that depend on each other, or are unsafe or broken in production. */
const envSchema = z
  .looseObject({})
  .superRefine((source, ctx) => {
    const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
    const missing = CLOUDINARY_KEYS.filter((key) => !source[key]?.trim());
    const provider = source.STORAGE_PROVIDER?.trim();
    if (provider === 'cloudinary') {
      missing.forEach((key) => issue(key, 'Needed when STORAGE_PROVIDER is cloudinary.'));
    } else if (provider !== 'none' && missing.length < CLOUDINARY_KEYS.length) {
      missing.forEach((key) => issue(key, 'Set all three CLOUDINARY_ values, or none.'));
    }
    if (source.NODE_ENV !== 'production') return;
    if (source.JWT_ACCESS_SECRET?.startsWith('replace-with')) {
      issue('JWT_ACCESS_SECRET', 'Replace the example value with a random secret.');
    }
    if (!source.CORS_ORIGINS?.trim()) {
      issue('CORS_ORIGINS', 'Set the website address, or browsers will be refused.');
    }
  })
  .pipe(envFields);

/**
 * Parse and validate an environment object. Exported for tests.
 * @param {Record<string, string | undefined>} source
 */
export function parseEnv(source) {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const data = result.data;
  return Object.freeze({
    ...data,
    COOKIE_SECURE: data.COOKIE_SECURE ?? data.NODE_ENV === 'production',
  });
}

export const env = parseEnv(process.env);
