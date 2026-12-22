import { actorContext, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './lessons.service.js';

export async function list(req, res) {
  sendSuccess(res, { data: await service.listLessons(req.validated.query, req.user) });
}

export async function getById(req, res) {
  const lesson = await service.getLesson(req.validated.params.id, req.user);
  sendSuccess(res, { data: { lesson } });
}

export async function create(req, res) {
  const lesson = await service.createLesson(req.validated.body, actorContext(req));
  sendSuccess(res, { data: { lesson }, message: 'Lesson created.', statusCode: 201 });
}

export async function update(req, res) {
  const { params, body } = req.validated;
  const lesson = await service.updateLesson(params.id, body, actorContext(req));
  sendSuccess(res, { data: { lesson }, message: 'Lesson updated.' });
}

/** Handler for one status change: publish, unpublish, archive, or restore. */
export const changeStatus = (transition, message) => async (req, res) => {
  const { id } = req.validated.params;
  const lesson = await service.changeLessonStatus(id, transition, actorContext(req));
  sendSuccess(res, { data: { lesson }, message });
};
