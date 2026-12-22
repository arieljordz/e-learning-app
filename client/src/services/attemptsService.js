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

/**
 * Save answers of an active attempt. Returns every answer the server has.
 * @param {{ questionId: string, selectedOptionId?: string, text?: string, clientSeq: number }[]} answers
 *   with `text` for fill-in-the-blank questions and `selectedOptionId` for the others
 */
export async function saveAnswers(id, answers) {
  const { data } = await apiClient.put(`/attempts/${id}/answers`, { answers });
  return data.data.answers;
}

/** Finish an attempt. The server grades the saved answers. */
export async function submitAttempt(id) {
  const { data } = await apiClient.post(`/attempts/${id}/submit`);
  return data.data.attempt;
}

export async function getAttempt(id, { signal } = {}) {
  const { data } = await apiClient.get(`/attempts/${id}`, { signal });
  return data.data.attempt;
}
