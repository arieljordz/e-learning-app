import { cleanParams } from '../utils/params.js';
import { apiClient } from './apiClient.js';

/** The signed-in student's own attempts, newest first, without questions. */
export async function listAttempts(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/attempts', { params: cleanParams(params), signal });
  return data.data;
}

/** Start a quiz, or get the attempt already in progress. */
export async function startAttempt(quizId) {
  const { data } = await apiClient.post(`/quizzes/${quizId}/attempts`);
  return data.data.attempt;
}

export async function getAttempt(id, { signal } = {}) {
  const { data } = await apiClient.get(`/attempts/${id}`, { signal });
  return data.data.attempt;
}
