import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';

const JWT_OPTIONS = { algorithm: 'HS256', issuer: 'elearning-api', audience: 'elearning-web' };

/** Sign a short-lived access token. Role is informational; the DB role is authoritative. */
export function signAccessToken({ userId, role, sessionId }, config) {
  return jwt.sign({ sub: String(userId), role, sid: String(sessionId) }, config.JWT_ACCESS_SECRET, {
    ...JWT_OPTIONS,
    expiresIn: config.ACCESS_TOKEN_TTL_SECONDS,
  });
}

/** Verify an access token. Throws jsonwebtoken errors (TokenExpiredError, JsonWebTokenError). */
export function verifyAccessToken(token, config) {
  return jwt.verify(token, config.JWT_ACCESS_SECRET, {
    algorithms: [JWT_OPTIONS.algorithm],
    issuer: JWT_OPTIONS.issuer,
    audience: JWT_OPTIONS.audience,
  });
}

/** Opaque, high-entropy refresh token (never stored in plain text). */
export function generateRefreshToken() {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}
