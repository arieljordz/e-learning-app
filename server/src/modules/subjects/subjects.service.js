import { AppError } from '../../utils/AppError.js';
import { toPersonRef } from '../../utils/dto.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { escapeRegex } from '../../utils/validators.js';
import { recordAudit } from '../audit/audit.service.js';
import { Subject } from './subject.model.js';

const CREATOR = { path: 'createdBy', select: 'firstName lastName' };

const notFound = () => AppError.notFound('Subject not found.');

const nameTaken = () =>
  new AppError('An active subject with this name already exists.', {
    statusCode: 409,
    code: 'SUBJECT_NAME_TAKEN',
  });

function toSubjectDTO(subject) {
  return {
    id: String(subject._id),
    name: subject.name,
    description: subject.description,
    isArchived: subject.isArchived,
    createdBy: toPersonRef(subject.createdBy),
    createdAt: subject.createdAt,
    updatedAt: subject.updatedAt,
  };
}

async function saveSubject(subject) {
  try {
    await subject.save();
  } catch (error) {
    if (error?.code === 11000) throw nameTaken();
    throw error;
  }
  return toSubjectDTO(await subject.populate(CREATOR));
}

/** Load a subject the actor may change: its creator or an admin (P-02). */
async function findManagedSubject(id, actor) {
  const subject = await Subject.findById(id);
  if (!subject) throw notFound();
  if (actor.role !== 'admin' && String(subject.createdBy) !== actor.id) {
    throw AppError.forbidden('Only the creator or an admin can change this subject.');
  }
  return subject;
}

const audit = (action, subject, { actor, ip }, metadata = {}) =>
  recordAudit({
    actorId: actor.id,
    action,
    targetType: 'subject',
    targetId: subject.id,
    metadata: { title: subject.name, ...metadata },
    ip,
  });

export async function listSubjects({ page, limit, q, status }, requester) {
  const filter = { isArchived: requester.role !== 'student' && status === 'archived' };
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');

  const [subjects, total] = await Promise.all([
    Subject.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort({ name: 1, _id: 1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .populate(CREATOR)
      .lean(),
    Subject.countDocuments(filter),
  ]);
  return buildPage({ items: subjects.map(toSubjectDTO), total, page, limit });
}

export async function getSubject(id, requester) {
  const subject = await Subject.findById(id).populate(CREATOR).lean();
  if (!subject || (subject.isArchived && requester.role === 'student')) throw notFound();
  return toSubjectDTO(subject);
}

export async function createSubject(input, context) {
  const subject = await saveSubject(new Subject({ ...input, createdBy: context.actor.id }));
  await audit('subject.created', subject, context);
  return subject;
}

export async function updateSubject(id, changes, context) {
  const document = await findManagedSubject(id, context.actor);
  document.set(changes);
  const subject = await saveSubject(document);
  await audit('subject.updated', subject, context, { fields: Object.keys(changes) });
  return subject;
}

/**
 * Archive (soft delete, P-06) or restore. Lessons already in an archived
 * subject keep their status; no new lesson can be added or published there.
 */
export async function setSubjectArchived(id, isArchived, context) {
  const document = await findManagedSubject(id, context.actor);
  const changed = document.isArchived !== isArchived;
  document.isArchived = isArchived;
  const subject = await saveSubject(document);
  if (changed) await audit(isArchived ? 'subject.archived' : 'subject.restored', subject, context);
  return subject;
}
