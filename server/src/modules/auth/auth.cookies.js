export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
// The refresh token is only sent to auth endpoints, never to the rest of the API.
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

function baseOptions(config) {
  return { httpOnly: true, secure: config.COOKIE_SECURE, sameSite: 'lax' };
}

export function setAuthCookies(res, { accessToken, refreshToken }, config) {
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...baseOptions(config),
    path: '/',
    maxAge: config.ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseOptions(config),
    path: REFRESH_COOKIE_PATH,
    maxAge: config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res, config) {
  res.clearCookie(ACCESS_COOKIE, { ...baseOptions(config), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...baseOptions(config), path: REFRESH_COOKIE_PATH });
}
