import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './reports.service.js';

export async function listResults(req, res) {
  sendSuccess(res, { data: await service.listResults(req.validated.query, req.user) });
}

export async function getQuizSummary(req, res) {
  const summary = await service.getQuizSummary(req.validated.params.id, req.user);
  sendSuccess(res, { data: { summary } });
}

export async function getAttemptResult(req, res) {
  const attempt = await service.getAttemptResult(req.validated.params.id, req.user);
  sendSuccess(res, { data: { attempt } });
}
