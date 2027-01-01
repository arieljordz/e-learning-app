import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { buildErrorBody } from '../utils/apiResponse.js';

/**
 * Build a rate limiter that answers in the shared error envelope.
 * Each call has its own in-memory store (per API instance). Use a shared
 * store (e.g. Redis) if the API is scaled horizontally. Counts per IP address,
 * or per address and `keySuffix(req)` when given.
 */
export function createRateLimiter({
  windowMs,
  limit,
  skipSuccessfulRequests = false,
  skip = () => false,
  wasSuccessful,
  keySuffix,
}) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    skip,
    ...(wasSuccessful && { requestWasSuccessful: wasSuccessful }),
    ...(keySuffix && { keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${keySuffix(req)}` }),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      res
        .status(429)
        .json(buildErrorBody('RATE_LIMITED', 'Too many requests. Please try again later.'));
    },
  });
}
