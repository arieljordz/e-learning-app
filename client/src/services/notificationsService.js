import { apiClient } from './apiClient.js';

/** The signed-in user's notifications, newest first, with `unreadCount`. */
export async function listNotifications(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/notifications', { params, signal });
  return data.data;
}

export async function getUnreadCount() {
  const { data } = await apiClient.get('/notifications/unread-count');
  return data.data.unreadCount;
}

/** Returns how many are still unread. */
export async function markRead(id) {
  const { data } = await apiClient.post(`/notifications/${id}/read`);
  return data.data.unreadCount;
}

/** Returns how many are still unread. */
export async function markAllRead() {
  const { data } = await apiClient.post('/notifications/read');
  return data.data.unreadCount;
}
