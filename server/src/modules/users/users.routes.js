import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../../utils/validators.js';
import { changePasswordBodySchema } from '../auth/auth.validation.js';
import { createUsersController } from './users.controller.js';
import {
  createUserBodySchema,
  listUsersQuerySchema,
  resetPasswordBodySchema,
  updateProfileBodySchema,
  updateStatusBodySchema,
} from './users.validation.js';

export function createUsersRouter(config) {
  const router = Router();
  const controller = createUsersController(config);
  const adminOnly = requireRole('admin');

  router.use(authenticate(config));

  // Self-service routes come before /:id so "me" is never parsed as an id.
  router.patch('/me', validate({ body: updateProfileBodySchema }), controller.updateMe);
  router.patch(
    '/me/password',
    validate({ body: changePasswordBodySchema }),
    controller.changeMyPassword,
  );

  router.get('/', adminOnly, validate({ query: listUsersQuerySchema }), controller.list);
  router.post('/', adminOnly, validate({ body: createUserBodySchema }), controller.create);
  router.get('/:id', validate({ params: idParamsSchema }), controller.getById);
  // Body is validated in the controller because the schema depends on the requester's role.
  router.patch('/:id', validate({ params: idParamsSchema }), controller.update);
  router.patch(
    '/:id/status',
    adminOnly,
    validate({ params: idParamsSchema, body: updateStatusBodySchema }),
    controller.setStatus,
  );
  router.patch(
    '/:id/password',
    adminOnly,
    validate({ params: idParamsSchema, body: resetPasswordBodySchema }),
    controller.resetPassword,
  );

  return router;
}
