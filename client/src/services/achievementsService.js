import { apiClient } from './apiClient.js';

/** The signed-in student's points, badges, and leaderboards. */
export async function getAchievements(_params, { signal } = {}) {
  const { data } = await apiClient.get('/achievements', { signal });
  return data.data.achievements;
}

/** Students get only what the class may see; the API decides. */
export async function getLeaderboard(classId, { signal } = {}) {
  const { data } = await apiClient.get(`/classes/${classId}/leaderboard`, { signal });
  return data.data.leaderboard;
}
