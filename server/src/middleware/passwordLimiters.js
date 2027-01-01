import { createRateLimiter } from './rateLimiter.js';

/** Wrong passwords one address may send across all accounts, times the limit per account. */
const ADDRESS_FACTOR = 10;

/**
 * Limits for every endpoint that checks a password. Use one set per app, so
 * wrong tries count together. Counts only failures, so normal sign-ins are never
 * throttled. The tight limit is per account: a class shares one address, and a
 * few mistyped passwords must not lock everyone out.
 */
export function createPasswordLimiters(config) {
  const failures = {
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    skipSuccessfulRequests: true,
    // Set when the password was right but something else went wrong.
    wasSuccessful: (req, res) => res.statusCode < 400 || req.passwordConfirmed === true,
  };
  return [
    createRateLimiter({ ...failures, limit: config.AUTH_RATE_LIMIT_MAX * ADDRESS_FACTOR }),
    createRateLimiter({
      ...failures,
      limit: config.AUTH_RATE_LIMIT_MAX,
      keySuffix: (req) =>
        String(req.user?.email ?? req.body?.email)
          .trim()
          .toLowerCase()
          .slice(0, 254),
    }),
  ];
}
