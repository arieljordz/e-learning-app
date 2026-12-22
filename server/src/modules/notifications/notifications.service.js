import { logger } from '../../config/logger.js';
import { AppError } from '../../utils/AppError.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { Class } from '../classes/class.model.js';
import { User } from '../users/user.model.js';
import { Notification } from './notification.model.js';

/** A notification must never break the action it is about. */
export async function safely(type, send) {
  try {
    await send();
  } catch (error) {
    logger.error({ err: error, type }, 'Failed to send notifications');
  }
}

const upsert = ({ userId, type, targetId }, update) => ({
  updateOne: { filter: { userId, type, targetId }, update, upsert: true },
});

/**
 * Notify one user. Sending the same one again (same type and target) makes it
 * unread and moves it to the top instead of adding another.
 * @param {{ userId: unknown, type: string, targetId: unknown, title: string }} event
 */
export function notifyUser({ title, ...key }) {
  return safely(key.type, () =>
    Notification.bulkWrite([
      upsert(key, { $set: { title, readAt: null, notifiedAt: new Date() } }),
    ]),
  );
}

/** Active students in these active classes, or every active student without classes (P-39). */
async function findAudience(classIds) {
  const filter = { role: 'student', isActive: true };
  if (classIds.length > 0) {
    filter._id = {
      $in: await Class.distinct('studentIds', { _id: { $in: classIds }, isArchived: false }),
    };
  }
  return User.distinct('_id', filter);
}

/**
 * Notify the students a lesson is for. Whoever already has this notification
 * keeps it as it is, so publishing again doesn't repeat it.
 * @param {{ classIds?: unknown[], type: string, targetId: unknown, title: string }} event
 */
export function notifyStudents({ classIds = [], type, targetId, title }) {
  return safely(type, async () => {
    const studentIds = await findAudience(classIds);
    if (studentIds.length === 0) return;
    const values = { title, readAt: null, notifiedAt: new Date() };
    await Notification.bulkWrite(
      studentIds.map((userId) => upsert({ userId, type, targetId }, { $setOnInsert: values })),
      { ordered: false },
    );
  });
}

const toNotification = (item) => ({
  id: String(item._id),
  type: item.type,
  targetId: String(item.targetId),
  title: item.title,
  isRead: item.readAt !== null,
  createdAt: item.notifiedAt,
});

export const countUnread = (userId) => Notification.countDocuments({ userId, readAt: null });

/** The user's own notifications, newest first. */
export async function listNotifications({ page, limit }, userId) {
  const [items, total, unreadCount] = await Promise.all([
    Notification.find({ userId })
      .sort({ notifiedAt: -1, _id: -1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .lean(),
    Notification.countDocuments({ userId }),
    countUnread(userId),
  ]);
  return { ...buildPage({ items: items.map(toNotification), total, page, limit }), unreadCount };
}

/** Someone else's notification is reported as 404. Returns how many are still unread. */
export async function markRead(id, userId) {
  if (!(await Notification.exists({ _id: id, userId }))) {
    throw AppError.notFound('Notification not found.');
  }
  await Notification.updateOne({ _id: id, userId, readAt: null }, { readAt: new Date() });
  return countUnread(userId);
}

export async function markAllRead(userId) {
  await Notification.updateMany({ userId, readAt: null }, { readAt: new Date() });
  return countUnread(userId);
}
