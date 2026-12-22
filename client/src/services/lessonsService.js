import { cleanParams } from '../utils/params.js';
import { apiClient } from './apiClient.js';

const lessonOf = ({ data }) => data.data.lesson;

/** Lists omit `content`; use getLesson() to read one. */
export async function listLessons(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/lessons', { params: cleanParams(params), signal });
  return data.data;
}

export const getLesson = async (id, { signal } = {}) =>
  lessonOf(await apiClient.get(`/lessons/${id}`, { signal }));

export const createLesson = async (input) => lessonOf(await apiClient.post('/lessons', input));

export const updateLesson = async (id, changes) =>
  lessonOf(await apiClient.patch(`/lessons/${id}`, changes));

/** @param {'publish' | 'unpublish' | 'archive' | 'restore'} action */
export const changeLessonStatus = async (id, action) =>
  lessonOf(
    action === 'archive'
      ? await apiClient.delete(`/lessons/${id}`)
      : await apiClient.post(`/lessons/${id}/${action}`),
  );
