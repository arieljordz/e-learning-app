import { AuditLog } from './auditLog.model.js';
import { logger } from '../../config/logger.js';
import { buildPage, toSkip } from '../../utils/pagination.js';

/**
 * Record an audit event. Failures are logged but never break the request
 * that triggered them.
 * @param {{ actorId?: unknown, action: string, targetType?: string, targetId?: unknown, metadata?: object, ip?: string }} event
 */
export async function recordAudit(event) {
  try {
    await AuditLog.create({
      actorId: event.actorId ?? null,
      action: event.action,
      targetType: event.targetType ?? null,
      targetId: event.targetId ?? null,
      metadata: event.metadata ?? {},
      ip: event.ip,
    });
  } catch (error) {
    logger.error({ err: error, action: event.action }, 'Failed to record audit event');
  }
}

function toAuditDTO(entry) {
  const actor =
    entry.actorId && typeof entry.actorId === 'object' && entry.actorId.email
      ? {
          id: String(entry.actorId._id),
          name: `${entry.actorId.firstName} ${entry.actorId.lastName}`,
          email: entry.actorId.email,
        }
      : null;
  return {
    id: String(entry._id),
    action: entry.action,
    actor,
    targetType: entry.targetType,
    targetId: entry.targetId ? String(entry.targetId) : null,
    metadata: entry.metadata ?? {},
    ip: entry.ip ?? null,
    createdAt: entry.createdAt,
  };
}

/** Paginated, filtered audit log for admins (newest first). */
export async function listAuditLogs({ page, limit, action, actorId, from, to }) {
  const filter = {};
  if (action) filter.action = action;
  if (actorId) filter.actorId = actorId;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }

  const [entries, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .populate('actorId', 'firstName lastName email')
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return buildPage({ items: entries.map(toAuditDTO), total, page, limit });
}
