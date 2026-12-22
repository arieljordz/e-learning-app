import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { AppError } from '../utils/AppError.js';

/** Added by the frontend host to every API request (see client/vercel.json). */
export const ORIGIN_SECRET_HEADER = 'x-origin-secret';
const CLIENT_IP_HEADER = 'x-vercel-forwarded-for';

const HEALTH_PATH = /^\/api\/v1\/health(\/|$)/i;

const digest = (value) => createHash('sha256').update(value).digest();

/**
 * Accept only requests that came through the frontend host, and use the visitor
 * address it reports as `req.ip`. Without this, every visitor would share the
 * proxy's address, and with it one rate limit. Health checks may come directly.
 * @param {string} secret shared with the frontend host
 */
export function trustedProxy(secret) {
  const expected = digest(secret);

  return (req, res, next) => {
    const received = req.get(ORIGIN_SECRET_HEADER) ?? '';
    if (timingSafeEqual(digest(received), expected)) {
      const ip = req.get(CLIENT_IP_HEADER)?.split(',')[0].trim();
      if (isIP(ip ?? '')) Object.defineProperty(req, 'ip', { value: ip, configurable: true });
      return next();
    }
    if (HEALTH_PATH.test(req.path)) return next();
    throw new AppError('Use the website to access this service.', {
      statusCode: 403,
      code: 'DIRECT_ACCESS_REFUSED',
    });
  };
}
