import { AppError } from '../utils/AppError.js';

export function notFound(req, res, next) {
  next(AppError.notFound(`Route ${req.method} ${req.path} not found.`));
}
