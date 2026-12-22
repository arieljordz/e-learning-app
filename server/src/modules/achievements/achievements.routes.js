import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { idParamsSchema } from '../../utils/validators.js';
import { getAchievements, getLeaderboard } from './achievements.service.js';

/** /achievements: a student's own points and badges */
export function createAchievementsRouter(config) {
  const router = Router();
  router.get('/', authenticate(config), requireRole('student'), async (req, res) => {
    sendSuccess(res, { data: { achievements: await getAchievements(req.user) } });
  });
  return router;
}

/** /classes/:id/leaderboard, for every role; the service checks who may see it */
export function createLeaderboardRouter(config) {
  const router = Router({ mergeParams: true });
  router.get('/', authenticate(config), validate({ params: idParamsSchema }), async (req, res) => {
    const leaderboard = await getLeaderboard(req.validated.params.id, req.user);
    sendSuccess(res, { data: { leaderboard } });
  });
  return router;
}
