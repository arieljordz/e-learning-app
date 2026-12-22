import { actorContext, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './subjects.service.js';

export async function list(req, res) {
  sendSuccess(res, { data: await service.listSubjects(req.validated.query, req.user) });
}

export async function getById(req, res) {
  const subject = await service.getSubject(req.validated.params.id, req.user);
  sendSuccess(res, { data: { subject } });
}

export async function create(req, res) {
  const subject = await service.createSubject(req.validated.body, actorContext(req));
  sendSuccess(res, { data: { subject }, message: 'Subject created.', statusCode: 201 });
}

export async function update(req, res) {
  const { params, body } = req.validated;
  const subject = await service.updateSubject(params.id, body, actorContext(req));
  sendSuccess(res, { data: { subject }, message: 'Subject updated.' });
}

export async function archive(req, res) {
  const { id } = req.validated.params;
  const subject = await service.setSubjectArchived(id, true, actorContext(req));
  sendSuccess(res, { data: { subject }, message: 'Subject archived.' });
}

export async function restore(req, res) {
  const { id } = req.validated.params;
  const subject = await service.setSubjectArchived(id, false, actorContext(req));
  sendSuccess(res, { data: { subject }, message: 'Subject restored.' });
}
