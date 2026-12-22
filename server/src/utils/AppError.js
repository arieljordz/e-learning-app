/**
 * Operational error with an HTTP status and a stable machine-readable code.
 * Throw these from services; the central error handler formats the response.
 */
export class AppError extends Error {
  /**
   * @param {string} message Safe, user-facing message.
   * @param {{ statusCode?: number, code?: string, details?: unknown[] }} [options]
   */
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', details = [] } = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Bad request.', details = []) {
    return new AppError(message, { statusCode: 400, code: 'BAD_REQUEST', details });
  }

  static forbidden(message = 'You do not have permission to perform this action.') {
    return new AppError(message, { statusCode: 403, code: 'FORBIDDEN' });
  }

  static conflict(code, message) {
    return new AppError(message, { statusCode: 409, code });
  }

  static notFound(message = 'Resource not found.') {
    return new AppError(message, { statusCode: 404, code: 'NOT_FOUND' });
  }
}
