import { cleanParams } from '../utils/params.js';
import { apiClient } from './apiClient.js';

const subjectOf = ({ data }) => data.data.subject;

export async function listSubjects(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/subjects', { params: cleanParams(params), signal });
  return data.data;
}

export const createSubject = async (input) => subjectOf(await apiClient.post('/subjects', input));

export const updateSubject = async (id, changes) =>
  subjectOf(await apiClient.patch(`/subjects/${id}`, changes));

export const archiveSubject = async (id) => subjectOf(await apiClient.delete(`/subjects/${id}`));

export const restoreSubject = async (id) =>
  subjectOf(await apiClient.post(`/subjects/${id}/restore`));
