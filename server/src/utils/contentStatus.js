import { AppError } from './AppError.js';

/** Publishing workflow shared by lessons and quizzes. */
export const CONTENT_STATUSES = Object.freeze(['draft', 'published', 'archived']);

const TRANSITIONS = {
  publish: { from: 'draft', to: 'published' },
  unpublish: { from: 'published', to: 'draft' },
  archive: { from: null, to: 'archived' },
  // Restored content comes back as a draft so nothing reappears to students by accident.
  restore: { from: 'archived', to: 'draft' },
};

/**
 * Apply a status change to a document without saving it. Returns false when
 * the document already has the target status (repeating a change is a no-op).
 * @param {{ status: string, publishedAt: Date | null }} document
 * @param {'publish' | 'unpublish' | 'archive' | 'restore'} transition
 * @param {{ noun: string, assertPublishable: () => Promise<void> }} options
 */
export async function applyTransition(document, transition, { noun, assertPublishable }) {
  const { from, to } = TRANSITIONS[transition];
  if (document.status === to) return false;
  if (from && document.status !== from) {
    throw AppError.conflict(
      `INVALID_${noun.toUpperCase()}_STATUS`,
      `Can't ${transition} this ${noun}: its status is ${document.status}.`,
    );
  }
  if (transition === 'publish') await assertPublishable();
  document.status = to;
  document.publishedAt = to === 'published' ? new Date() : null;
  return true;
}

/**
 * Owned content a user may see: students published items, teachers their own in
 * any status, admins everything. Services report anything else as 404, so its
 * existence is not revealed.
 */
export function visibilityScope({ id, role }) {
  if (role === 'admin') return {};
  if (role === 'teacher') return { teacherId: id };
  return { status: 'published' };
}
