import { cleanParams } from '../utils/params.js';
import { apiClient } from './apiClient.js';

const bankOf = ({ data }) => data.data.questionBank;

/** Staff only. Lists omit questions; use getQuestionBank() to read them. */
export async function listQuestionBanks(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/question-banks', { params: cleanParams(params), signal });
  return data.data;
}

export const getQuestionBank = async (id, { signal } = {}) =>
  bankOf(await apiClient.get(`/question-banks/${id}`, { signal }));

export const createQuestionBank = async (input) =>
  bankOf(await apiClient.post('/question-banks', input));

export const updateQuestionBank = async (id, changes) =>
  bankOf(await apiClient.patch(`/question-banks/${id}`, changes));

export const archiveQuestionBank = async (id) =>
  bankOf(await apiClient.delete(`/question-banks/${id}`));

export const restoreQuestionBank = async (id) =>
  bankOf(await apiClient.post(`/question-banks/${id}/restore`));
