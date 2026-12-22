import { actorContext, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './reports.service.js';

export async function listResults(req, res) {
  sendSuccess(res, { data: await service.listResults(req.validated.query, req.user) });
}

export async function getQuizSummary(req, res) {
  const summary = await service.getQuizSummary(req.validated.params.id, req.user);
  sendSuccess(res, { data: { summary } });
}

export async function gradeEssays(req, res) {
  const { params, body } = req.validated;
  const attempt = await service.gradeEssays(params.id, body.grades, actorContext(req));
  sendSuccess(res, { data: { attempt }, message: 'Grades saved.' });
}

export async function getAttemptResult(req, res) {
  const attempt = await service.getAttemptResult(req.validated.params.id, req.user);
  sendSuccess(res, { data: { attempt } });
}
