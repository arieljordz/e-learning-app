import { AppError } from '../../utils/AppError.js';
import { toPersonRef } from '../../utils/dto.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { escapeRegex } from '../../utils/validators.js';
import { recordAudit } from '../audit/audit.service.js';
import { Subject } from '../subjects/subject.model.js';
import { Lesson } from './lesson.model.js';
import { hasReadableText, sanitizeLessonHtml } from './lessonContent.js';

const REFERENCES = [
  { path: 'subjectId', select: 'name isArchived' },
  { path: 'teacherId', select: 'firstName lastName' },
];

const notFound = () => AppError.notFound('Lesson not found.');
const conflict = (code, message) => new AppError(message, { statusCode: 409, code });

const toLessonSummary = (lesson) => ({
  id: String(lesson._id),
  title: lesson.title,
  description: lesson.description,
  type: lesson.type,
  category: lesson.category,
  subject: lesson.subjectId && {
    id: String(lesson.subjectId._id),
    name: lesson.subjectId.name,
    isArchived: lesson.subjectId.isArchived,
  },
  teacher: toPersonRef(lesson.teacherId),
  status: lesson.status,
  publishedAt: lesson.publishedAt,
  createdAt: lesson.createdAt,
  updatedAt: lesson.updatedAt,
});

const toLessonDTO = (lesson) => ({ ...toLessonSummary(lesson), content: lesson.content });

/**
 * The lessons a user may see (P-03): students get published lessons, teachers
 * their own in any status, admins everything. Anything outside the scope is
 * reported as 404 so its existence is not revealed.
 */
function visibilityScope({ id, role }) {
  if (role === 'admin') return {};
  if (role === 'teacher') return { teacherId: id };
  return { status: 'published' };
}

/** For staff-only routes: what a teacher or admin can see is also what they can edit. */
async function findManagedLesson(id, actor) {
  const lesson = await Lesson.findOne({ $and: [{ _id: id }, visibilityScope(actor)] });
  if (!lesson) throw notFound();
  return lesson;
}

const isActiveSubject = (id) => Subject.exists({ _id: id, isArchived: false });

async function assertUsableSubject(subjectId) {
  if (await isActiveSubject(subjectId)) return;
  throw new AppError('Please check the submitted fields.', {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    details: [{ path: 'subjectId', message: 'Choose an active subject.' }],
  });
}

function assertPublishable(content) {
  if (!hasReadableText(content)) {
    throw conflict('LESSON_INCOMPLETE', 'A published lesson needs some content.');
  }
}

async function saveLesson(lesson, action, { actor, ip }, metadata = {}) {
  await lesson.save();
  await recordAudit({
    actorId: actor.id,
    action,
    targetType: 'lesson',
    targetId: lesson._id,
    metadata: { title: lesson.title, ...metadata },
    ip,
  });
  return toLessonDTO(await lesson.populate(REFERENCES));
}

export async function listLessons(query, requester) {
  const { page, limit, q, subjectId, teacherId, type, status, sort } = query;
  const conditions = [
    // Archived lessons are listed only when asked for.
    { status: status ?? { $ne: 'archived' } },
    // Combined with $and so a filter can only narrow the scope, never replace it.
    visibilityScope(requester),
  ];
  if (subjectId) conditions.push({ subjectId });
  if (teacherId) conditions.push({ teacherId });
  if (type) conditions.push({ type });
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    conditions.push({ $or: [{ title: pattern }, { description: pattern }, { category: pattern }] });
  }
  const filter = { $and: conditions };

  const direction = sort.startsWith('-') ? -1 : 1;
  const [lessons, total] = await Promise.all([
    Lesson.find(filter)
      .select('-content')
      .sort({ [sort.replace(/^-/, '')]: direction, _id: direction })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .populate(REFERENCES)
      .lean(),
    Lesson.countDocuments(filter),
  ]);
  return buildPage({ items: lessons.map(toLessonSummary), total, page, limit });
}

export async function getLesson(id, requester) {
  const lesson = await Lesson.findOne({ $and: [{ _id: id }, visibilityScope(requester)] })
    .populate(REFERENCES)
    .lean();
  if (!lesson) throw notFound();
  return toLessonDTO(lesson);
}

export async function createLesson(input, context) {
  await assertUsableSubject(input.subjectId);
  const lesson = new Lesson({
    ...input,
    content: sanitizeLessonHtml(input.content),
    teacherId: context.actor.id,
  });
  return saveLesson(lesson, 'lesson.created', context);
}

export async function updateLesson(id, changes, context) {
  const lesson = await findManagedLesson(id, context.actor);
  if (lesson.status === 'archived') {
    throw conflict('LESSON_ARCHIVED', 'Restore this lesson before editing it.');
  }
  // An unchanged subject stays valid even if it has since been archived.
  if (changes.subjectId && changes.subjectId.toLowerCase() !== String(lesson.subjectId)) {
    await assertUsableSubject(changes.subjectId);
  }
  lesson.set(changes);
  if (changes.content !== undefined) {
    lesson.content = sanitizeLessonHtml(changes.content);
    if (lesson.status === 'published') assertPublishable(lesson.content);
  }
  return saveLesson(lesson, 'lesson.updated', context, { fields: Object.keys(changes) });
}

/** Allowed status changes. Repeating one that already applied is a no-op. */
const TRANSITIONS = {
  publish: { from: 'draft', to: 'published', action: 'lesson.published' },
  unpublish: { from: 'published', to: 'draft', action: 'lesson.unpublished' },
  archive: { from: null, to: 'archived', action: 'lesson.archived' },
  // Restored lessons come back as drafts so nothing reappears to students by accident.
  restore: { from: 'archived', to: 'draft', action: 'lesson.restored' },
};

export async function changeLessonStatus(id, transition, context) {
  const { from, to, action } = TRANSITIONS[transition];
  const lesson = await findManagedLesson(id, context.actor);
  if (lesson.status === to) return toLessonDTO(await lesson.populate(REFERENCES));
  if (from && lesson.status !== from) {
    throw conflict(
      'INVALID_LESSON_STATUS',
      `Can't ${transition} this lesson: its status is ${lesson.status}.`,
    );
  }
  if (transition === 'publish') {
    assertPublishable(lesson.content);
    if (!(await isActiveSubject(lesson.subjectId))) {
      throw conflict('SUBJECT_ARCHIVED', 'Move this lesson to an active subject to publish it.');
    }
  }
  lesson.status = to;
  lesson.publishedAt = to === 'published' ? new Date() : null;
  return saveLesson(lesson, action, context);
}
