import { cleanParams } from '../utils/params.js';
import { apiClient } from './apiClient.js';

const classOf = ({ data }) => data.data.class;

/** Own classes for teachers, all for admins, enrolled ones for students. */
export async function listClasses(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/classes', { params: cleanParams(params), signal });
  return data.data;
}

export const getClass = async (id, { signal } = {}) =>
  classOf(await apiClient.get(`/classes/${id}`, { signal }));

export const createClass = async (input) => classOf(await apiClient.post('/classes', input));

export const updateClass = async (id, changes) =>
  classOf(await apiClient.patch(`/classes/${id}`, changes));

export const archiveClass = async (id) => classOf(await apiClient.delete(`/classes/${id}`));

export const restoreClass = async (id) => classOf(await apiClient.post(`/classes/${id}/restore`));

/** Active students who are not in the class yet: id and name only. */
export async function listCandidates({ classId, ...params }, { signal } = {}) {
  const { data } = await apiClient.get(`/classes/${classId}/candidates`, {
    params: cleanParams(params),
    signal,
  });
  return data.data;
}

export const addStudents = async (id, studentIds) =>
  classOf(await apiClient.post(`/classes/${id}/students`, { studentIds }));

/** Create an account in the class: `{ student, temporaryPassword }`, shown only this once. */
export async function createStudent(id, input) {
  const { data } = await apiClient.post(`/classes/${id}/students/new`, input);
  return data.data;
}

/** New temporary password for a student you created, as from `createStudent`. */
export async function resetStudentPassword(id, studentId) {
  const { data } = await apiClient.post(`/classes/${id}/students/${studentId}/password-reset`);
  return data.data;
}

export const removeStudent = async (id, studentId) =>
  classOf(await apiClient.delete(`/classes/${id}/students/${studentId}`));
