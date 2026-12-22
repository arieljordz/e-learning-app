import { actorContext, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './classes.service.js';

const sendClass = (res, data, message, statusCode) =>
  sendSuccess(res, { data: { class: data }, message, statusCode });

export async function list(req, res) {
  sendSuccess(res, { data: await service.listClasses(req.validated.query, req.user) });
}

export async function getById(req, res) {
  sendClass(res, await service.getClass(req.validated.params.id, req.user));
}

export async function create(req, res) {
  const created = await service.createClass(req.validated.body, actorContext(req));
  sendClass(res, created, 'Class created.', 201);
}

export async function update(req, res) {
  const { params, body } = req.validated;
  sendClass(res, await service.updateClass(params.id, body, actorContext(req)), 'Class updated.');
}

export const setArchived = (isArchived) => async (req, res) => {
  const { id } = req.validated.params;
  const changed = await service.setClassArchived(id, isArchived, actorContext(req));
  sendClass(res, changed, isArchived ? 'Class archived.' : 'Class restored.');
};

export async function listCandidates(req, res) {
  const { params, query } = req.validated;
  sendSuccess(res, { data: await service.listCandidates(params.id, query, req.user) });
}

export async function addStudents(req, res) {
  const { params, body } = req.validated;
  const changed = await service.addStudents(params.id, body.studentIds, actorContext(req));
  sendClass(res, changed, 'Students added.');
}

/** The only response that ever contains the temporary password. */
export async function createStudent(req, res) {
  const { params, body } = req.validated;
  const data = await service.createStudent(params.id, body, actorContext(req));
  sendSuccess(res, { data, message: 'Student created and added.', statusCode: 201 });
}

export async function resetStudentPassword(req, res) {
  const { id, studentId } = req.validated.params;
  const data = await service.resetStudentPassword(id, studentId, actorContext(req));
  sendSuccess(res, { data, message: 'Temporary password set.' });
}

export async function removeStudent(req, res) {
  const { id, studentId } = req.validated.params;
  sendClass(res, await service.removeStudent(id, studentId, actorContext(req)), 'Student removed.');
}
