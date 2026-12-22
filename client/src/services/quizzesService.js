import { cleanParams } from '../utils/params.js';
import { apiClient } from './apiClient.js';

const quizOf = ({ data }) => data.data.quiz;

/** Staff only. Lists omit questions; use getQuiz() to read them. */
export async function listQuizzes(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/quizzes', { params: cleanParams(params), signal });
  return data.data;
}

/** The first 100 quizzes of one lesson. */
export async function listLessonQuizzes(lessonId, { signal } = {}) {
  const { data } = await apiClient.get(`/lessons/${lessonId}/quizzes`, {
    params: { limit: 100 },
    signal,
  });
  return data.data;
}

export const getQuiz = async (id, { signal } = {}) =>
  quizOf(await apiClient.get(`/quizzes/${id}`, { signal }));

export const createQuiz = async (lessonId, input) =>
  quizOf(await apiClient.post(`/lessons/${lessonId}/quizzes`, input));

export const updateQuiz = async (id, changes) =>
  quizOf(await apiClient.patch(`/quizzes/${id}`, changes));

/** @param {'publish' | 'unpublish' | 'archive' | 'restore'} action */
export const changeQuizStatus = async (id, action) =>
  quizOf(
    action === 'archive'
      ? await apiClient.delete(`/quizzes/${id}`)
      : await apiClient.post(`/quizzes/${id}/${action}`),
  );
