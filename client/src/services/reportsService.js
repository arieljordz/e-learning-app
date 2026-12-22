import { cleanParams } from '../utils/params.js';
import { apiClient } from './apiClient.js';

/** Staff only: finished attempts on the user's quizzes (every quiz for admins). */
export async function listResults(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/teacher/results', { params: cleanParams(params), signal });
  return data.data;
}

/** Staff only: participation and scores of one quiz. */
export async function getQuizSummary(quizId, { signal } = {}) {
  const { data } = await apiClient.get(`/teacher/quizzes/${quizId}/summary`, { signal });
  return data.data.summary;
}

const limitPath = ({ quizId, studentId }) =>
  `/teacher/quizzes/${quizId}/students/${studentId}/attempts`;
const limitOf = ({ data }) => data.data.attemptLimit;

/** Staff only: `{ maxAttempts, extraAttempts, used, left }` of one student and quiz. */
export const getAttemptLimit = async (ids, { signal } = {}) =>
  limitOf(await apiClient.get(limitPath(ids), { signal }));

/** Staff only: set the total number of extra attempts. */
export const setExtraAttempts = async (ids, extraAttempts) =>
  limitOf(await apiClient.put(limitPath(ids), { extraAttempts }));

/** Staff only: grade every essay of an attempt. Resolves to the attempt with its final result. */
export async function gradeEssays(id, grades) {
  const { data } = await apiClient.post(`/teacher/results/${id}/grades`, { grades });
  return data.data.attempt;
}

/** One finished attempt. `review` is null when the student may not see the answers. */
export async function getAttemptResult(id, { signal } = {}) {
  const { data } = await apiClient.get(`/attempts/${id}/result`, { signal });
  return data.data.attempt;
}
