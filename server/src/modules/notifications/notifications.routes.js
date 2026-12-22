import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { paginationFields } from '../../utils/pagination.js';
import { idParamsSchema } from '../../utils/validators.js';
import { list, markAllRead, markRead, unreadCount } from './notifications.controller.js';

/** /notifications: every user's own, whatever their role */
export function createNotificationsRouter(config) {
  const router = Router();
  router.use(authenticate(config));
  router.get('/', validate({ query: z.strictObject(paginationFields) }), list);
  router.get('/unread-count', unreadCount);
  router.post('/read', markAllRead);
  router.post('/:id/read', validate({ params: idParamsSchema }), markRead);
  return router;
}
