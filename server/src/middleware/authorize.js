import { AppError } from '../utils/AppError.js';

/**
 * Allow only the given roles. Must run after authenticate().
 * Resource ownership is checked separately in services.
 * @param {...('admin' | 'teacher' | 'student')} roles
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new AppError('You do not have permission to perform this action.', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
    next();
  };
}
