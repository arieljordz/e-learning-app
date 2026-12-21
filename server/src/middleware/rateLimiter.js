import { rateLimit } from 'express-rate-limit';
import { buildErrorBody } from '../utils/apiResponse.js';

/**
 * Build a rate limiter that answers in the shared error envelope.
 * A stricter instance will protect auth endpoints in Phase 2.
 */
export function createRateLimiter({ windowMs, limit }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      res
        .status(429)
        .json(buildErrorBody('RATE_LIMITED', 'Too many requests. Please try again later.'));
    },
  });
}
