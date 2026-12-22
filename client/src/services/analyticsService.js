import { cleanParams } from '../utils/params.js';
import { apiClient } from './apiClient.js';

/** Staff only: how each question was answered, in one class or by everyone. */
export async function getQuizAnalytics({ quizId, classId }, { signal } = {}) {
  const { data } = await apiClient.get(`/teacher/quizzes/${quizId}/analytics`, {
    params: cleanParams({ classId }),
    signal,
  });
  return data.data.analytics;
}

/** Staff only: best scores of a class by student and by quiz. */
export async function getClassAnalytics(classId, { signal } = {}) {
  const { data } = await apiClient.get(`/teacher/classes/${classId}/analytics`, { signal });
  return data.data.analytics;
}
