import { isIP } from 'node:net';

/**
 * Use the visitor address the hosting platform reports in `header` as `req.ip`.
 * Behind several proxies, `X-Forwarded-For` hops can't be counted reliably, and
 * visitors would share a proxy's address, and with it one rate limit.
 *
 * Only safe when the platform sets the header itself and visitors can't.
 * @param {string} header lower-case header name
 */
export function clientAddress(header) {
  return (req, res, next) => {
    const ip = req.get(header)?.trim() ?? '';
    // Internal health checks arrive without the header and keep the socket address.
    if (isIP(ip)) Object.defineProperty(req, 'ip', { value: ip, configurable: true });
    next();
  };
}
