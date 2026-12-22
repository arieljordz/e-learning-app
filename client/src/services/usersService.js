import { cleanParams } from '../utils/params.js';
import { apiClient } from './apiClient.js';

/** @returns {Promise<{ items: object[], pagination: { page: number, limit: number, total: number, totalPages: number } }>} */
export async function listUsers(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/users', { params: cleanParams(params), signal });
  return data.data;
}

export async function createUser(input) {
  const { data } = await apiClient.post('/users', input);
  return data.data.user;
}

export async function updateUser(id, changes) {
  const { data } = await apiClient.patch(`/users/${id}`, changes);
  return data.data.user;
}

export async function setUserStatus(id, isActive) {
  const { data } = await apiClient.patch(`/users/${id}/status`, { isActive });
  return data.data.user;
}

export async function resetUserPassword(id, password) {
  const { data } = await apiClient.patch(`/users/${id}/password`, { password });
  return data.data.user;
}

export async function listAuditLogs(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/audit-logs', { params: cleanParams(params), signal });
  return data.data;
}
