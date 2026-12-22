import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './notifications.service.js';

export async function list(req, res) {
  sendSuccess(res, { data: await service.listNotifications(req.validated.query, req.user.id) });
}

export async function unreadCount(req, res) {
  sendSuccess(res, { data: { unreadCount: await service.countUnread(req.user.id) } });
}

export async function markRead(req, res) {
  const count = await service.markRead(req.validated.params.id, req.user.id);
  sendSuccess(res, { data: { unreadCount: count } });
}

export async function markAllRead(req, res) {
  sendSuccess(res, { data: { unreadCount: await service.markAllRead(req.user.id) } });
}
