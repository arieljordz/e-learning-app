import { apiClient } from './apiClient.js';
import { WAKE_TIMEOUT_MS } from './serverWakeUp.js';

/** Sign in. The API sets HTTP-only cookies; the body carries only the user profile. */
export async function login({ email, password }) {
  const { data } = await apiClient.post(
    '/auth/login',
    { email, password },
    // The login page may have been open so long that the server went to sleep.
    { timeout: WAKE_TIMEOUT_MS },
  );
  return data.data.user;
}

export async function logout() {
  await apiClient.post('/auth/logout');
}

export async function fetchCurrentUser() {
  const { data } = await apiClient.get('/auth/me');
  return data.data.user;
}

export async function updateProfile(changes) {
  const { data } = await apiClient.patch('/users/me', changes);
  return data.data.user;
}

export async function changePassword({ currentPassword, newPassword }) {
  const { data } = await apiClient.patch('/users/me/password', { currentPassword, newPassword });
  return data.data.user;
}
