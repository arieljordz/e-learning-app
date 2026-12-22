import { actorContext, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './quizzes.service.js';

export async function list(req, res) {
  sendSuccess(res, { data: await service.listQuizzes(req.validated.query, req.user) });
}

export async function listForLesson(req, res) {
  const { params, query } = req.validated;
  sendSuccess(res, { data: await service.listQuizzes(query, req.user, params) });
}

export async function getById(req, res) {
  const quiz = await service.getQuiz(req.validated.params.id, req.user);
  sendSuccess(res, { data: { quiz } });
}

export async function create(req, res) {
  const { params, body } = req.validated;
  const quiz = await service.createQuiz(params.lessonId, body, actorContext(req));
  sendSuccess(res, { data: { quiz }, message: 'Quiz created.', statusCode: 201 });
}

export async function update(req, res) {
  const { params, body } = req.validated;
  const quiz = await service.updateQuiz(params.id, body, actorContext(req));
  sendSuccess(res, { data: { quiz }, message: 'Quiz updated.' });
}

/** Handler for one status change: publish, unpublish, archive, or restore. */
export const changeStatus = (transition, message) => async (req, res) => {
  const { id } = req.validated.params;
  const quiz = await service.changeQuizStatus(id, transition, actorContext(req));
  sendSuccess(res, { data: { quiz }, message });
};
