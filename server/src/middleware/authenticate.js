import jwt from 'jsonwebtoken';
import { isValidObjectId } from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { ACCESS_COOKIE } from '../modules/auth/auth.cookies.js';
import { verifyAccessToken } from '../modules/auth/tokens.js';
import { Session } from '../modules/auth/session.model.js';
import { User } from '../modules/users/user.model.js';

const unauthorized = (code, message) => new AppError(message, { statusCode: 401, code });

/**
 * Require a valid access-token cookie. The user is re-read from the database
 * on every request so deactivation, role changes, and password changes take
 * effect immediately. Sets req.user = { id, role, email, firstName, lastName }.
 */
export function authenticate(config) {
  return async (req, res, next) => {
    const token = req.cookies?.[ACCESS_COOKIE];
    if (!token) throw unauthorized('AUTH_REQUIRED', 'Authentication required.');

    let payload;
    try {
      payload = verifyAccessToken(token, config);
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw unauthorized('TOKEN_EXPIRED', 'Session expired.');
      }
      throw unauthorized('INVALID_TOKEN', 'Invalid session.');
    }

    const [user, session] = await Promise.all([
      User.findById(payload.sub)
        .select('firstName lastName email role isActive passwordChangedAt mustChangePassword')
        .lean(),
      // Restoring a backup removes the sessions of everyone whose account it replaced.
      isValidObjectId(payload.sid) && Session.exists({ _id: payload.sid }),
    ]);

    if (!user || !session) throw unauthorized('INVALID_TOKEN', 'Invalid session.');
    if (!user.isActive) {
      throw new AppError('This account is inactive.', {
        statusCode: 403,
        code: 'ACCOUNT_INACTIVE',
      });
    }
    // JWT iat has one-second resolution.
    if (
      user.passwordChangedAt &&
      payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)
    ) {
      throw unauthorized('INVALID_TOKEN', 'Session ended after a password change.');
    }

    req.user = {
      id: String(user._id),
      role: user.role,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      mustChangePassword: Boolean(user.mustChangePassword),
    };
    req.sessionId = payload.sid;
    next();
  };
}
