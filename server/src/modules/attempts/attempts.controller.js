import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './attempts.service.js';

/** Any request body is ignored: the server decides the times and the questions. */
export async function start(req, res) {
  const { attempt, created } = await service.startAttempt(req.validated.params.quizId, req.user);
  sendSuccess(res, {
    data: { attempt },
    message: created ? 'Quiz started.' : 'Quiz already in progress.',
    statusCode: created ? 201 : 200,
  });
}

export async function getById(req, res) {
  const attempt = await service.getAttempt(req.validated.params.id, req.user);
  sendSuccess(res, { data: { attempt } });
}

export async function saveAnswers(req, res) {
  const { params, body } = req.validated;
  const answers = await service.saveAnswers(params.id, body.answers, req.user);
  sendSuccess(res, { data: { answers }, message: 'Answers saved.' });
}

/** Any request body is ignored: only answers already saved are graded. */
export async function submit(req, res) {
  const attempt = await service.submitAttempt(req.validated.params.id, req.user);
  sendSuccess(res, { data: { attempt }, message: 'Quiz submitted.' });
}

export async function list(req, res) {
  sendSuccess(res, { data: await service.listAttempts(req.validated.query, req.user) });
}
