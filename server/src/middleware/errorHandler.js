import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { buildErrorBody } from '../utils/apiResponse.js';
import { logger } from '../config/logger.js';

/**
 * Map any thrown value to { statusCode, code, message, details }.
 * Unknown errors become a generic 500 so internals never leak to clients.
 */
function normalizeError(err) {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    };
  }

  if (err instanceof ZodError) {
    return {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Please check the submitted fields.',
      details: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    };
  }

  // body-parser errors (malformed JSON, oversized payloads).
  if (err?.type === 'entity.parse.failed') {
    return {
      statusCode: 400,
      code: 'MALFORMED_JSON',
      message: 'Request body is not valid JSON.',
      details: [],
    };
  }
  if (err?.type === 'entity.too.large') {
    return {
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body is too large.',
      details: [],
    };
  }

  if (err instanceof mongoose.Error.CastError) {
    return { statusCode: 400, code: 'INVALID_ID', message: 'Invalid identifier.', details: [] };
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Please check the submitted fields.',
      details: Object.values(err.errors).map((e) => ({ path: e.path, message: e.message })),
    };
  }
  if (err instanceof mongoose.Error.VersionError) {
    return {
      statusCode: 409,
      code: 'EDIT_CONFLICT',
      message: 'This was changed by another request. Reload and try again.',
      details: [],
    };
  }
  if (err?.code === 11000) {
    return {
      statusCode: 409,
      code: 'DUPLICATE_RESOURCE',
      message: 'Resource already exists.',
      details: [],
    };
  }

  return {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred.',
    details: [],
  };
}

// Express identifies error middleware by its four-argument signature.
export function errorHandler(err, req, res, next) {
  const { statusCode, code, message, details } = normalizeError(err);

  const log = req.log ?? logger;
  if (statusCode >= 500) {
    log.error({ err }, 'Unhandled error');
  } else {
    log.debug({ code, statusCode }, 'Request rejected');
  }

  res.status(statusCode).json(buildErrorBody(code, message, details));
}
