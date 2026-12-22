import { rateLimit } from 'express-rate-limit';
import { buildErrorBody } from '../utils/apiResponse.js';

/**
 * Build a rate limiter that answers in the shared error envelope.
 * Each call has its own in-memory store (per API instance). Use a shared
 * store (e.g. Redis) if the API is scaled horizontally.
 */
export function createRateLimiter({
  windowMs,
  limit,
  skipSuccessfulRequests = false,
  skip = () => false,
}) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    skip,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      res
        .status(429)
        .json(buildErrorBody('RATE_LIMITED', 'Too many requests. Please try again later.'));
    },
  });
}
