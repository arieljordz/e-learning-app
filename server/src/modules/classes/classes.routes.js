import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../../utils/validators.js';
import * as controller from './classes.controller.js';
import {
  addStudentsBodySchema,
  classStudentParamsSchema,
  createClassBodySchema,
  listCandidatesQuerySchema,
  listClassesQuerySchema,
  updateClassBodySchema,
} from './classes.validation.js';

export function createClassesRouter(config) {
  const router = Router();
  const staffOnly = requireRole('teacher', 'admin');
  const params = idParamsSchema;
  const byId = validate({ params });

  router.use(authenticate(config));

  router.get('/', validate({ query: listClassesQuerySchema }), controller.list);
  router.get('/:id', byId, controller.getById);
  // A class belongs to the teacher who creates it, so admins manage classes but don't create them.
  router.post(
    '/',
    requireRole('teacher'),
    validate({ body: createClassBodySchema }),
    controller.create,
  );

  router.use(staffOnly);
  router.patch('/:id', validate({ params, body: updateClassBodySchema }), controller.update);
  router.delete('/:id', byId, controller.setArchived(true));
  router.post('/:id/restore', byId, controller.setArchived(false));
  router.get(
    '/:id/candidates',
    validate({ params, query: listCandidatesQuerySchema }),
    controller.listCandidates,
  );
  router.post(
    '/:id/students',
    validate({ params, body: addStudentsBodySchema }),
    controller.addStudents,
  );
  router.delete(
    '/:id/students/:studentId',
    validate({ params: classStudentParamsSchema }),
    controller.removeStudent,
  );

  return router;
}
