import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { toUserDTO } from '../users/user.dto.js';
import { User } from '../users/user.model.js';
import { AppError } from '../../utils/AppError.js';
import { REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from './auth.cookies.js';
import { loginBodySchema } from './auth.validation.js';
import * as authService from './auth.service.js';

const requestContext = (req) => ({ ip: req.ip, userAgent: req.get('user-agent') });

/**
 * /api/v1/auth. Public registration is intentionally absent (decision P-01):
 * accounts are created by admins via POST /users.
 */
export function createAuthRouter(config, { passwordLimiters }) {
  const router = Router();

  router.post('/login', passwordLimiters, validate({ body: loginBodySchema }), async (req, res) => {
    const { user, tokens } = await authService.login(
      req.validated.body,
      requestContext(req),
      config,
    );
    setAuthCookies(res, tokens, config);
    sendSuccess(res, { data: { user: toUserDTO(user) }, message: 'Signed in.' });
  });

  router.post('/refresh', async (req, res) => {
    try {
      const { user, tokens } = await authService.refreshSession(
        req.cookies?.[REFRESH_COOKIE],
        requestContext(req),
        config,
      );
      setAuthCookies(res, tokens, config);
      sendSuccess(res, { data: { user: toUserDTO(user) }, message: 'Session refreshed.' });
    } catch (error) {
      // A superseded token means another request already set fresh cookies, and
      // during a restore the session still exists.
      const keep = ['REFRESH_SUPERSEDED', 'CHANGES_PAUSED'];
      if (!(error instanceof AppError && keep.includes(error.code))) clearAuthCookies(res, config);
      throw error;
    }
  });

  // Works without a valid access token so an expired session can still log out.
  router.post('/logout', async (req, res) => {
    await authService.logout(req.cookies?.[REFRESH_COOKIE], { ip: req.ip });
    clearAuthCookies(res, config);
    sendSuccess(res, { message: 'Signed out.' });
  });

  router.get('/me', authenticate(config), async (req, res) => {
    const user = await User.findById(req.user.id).lean();
    sendSuccess(res, { data: { user: toUserDTO(user) } });
  });

  return router;
}
