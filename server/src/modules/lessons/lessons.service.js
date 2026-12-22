import { AppError } from '../../utils/AppError.js';
import { applyTransition, visibilityScope } from '../../utils/contentStatus.js';
import { toPersonRef } from '../../utils/dto.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { escapeRegex } from '../../utils/validators.js';
import { recordAudit } from '../audit/audit.service.js';
import { areActiveClassesOf, findStudentClassIds } from '../classes/classes.service.js';
import { notifyStudents } from '../notifications/notifications.service.js';
import { Subject } from '../subjects/subject.model.js';
import { Lesson } from './lesson.model.js';
import { hasContent, sanitizeLessonHtml } from './lessonContent.js';

const REFERENCES = [
  { path: 'subjectId', select: 'name isArchived' },
  { path: 'teacherId', select: 'firstName lastName' },
  { path: 'classIds', select: 'name section isArchived' },
];

const notFound = () => AppError.notFound('Lesson not found.');

/** What students see. The classes a lesson is assigned to are for staff only. */
const toStudentSummary = (lesson) => ({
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

const toStaffSummary = (lesson) => ({
  ...toStudentSummary(lesson),
  classes: (lesson.classIds ?? []).map(({ _id, name, section, isArchived }) => ({
    id: String(_id),
    name,
    section,
    isArchived,
  })),
});

const summaryFor = ({ role }) => (role === 'student' ? toStudentSummary : toStaffSummary);

const toStaffLesson = (lesson) => ({ ...toStaffSummary(lesson), content: lesson.content });

/**
 * Lessons the requester may see. Students see published lessons for everyone,
 * plus those assigned to an active class they are in (P-39).
 */
async function lessonScope(requester) {
  const scope = visibilityScope(requester);
  if (requester.role !== 'student') return scope;
  const classIds = await findStudentClassIds(requester.id);
  return { ...scope, $or: [{ 'classIds.0': { $exists: false } }, { classIds: { $in: classIds } }] };
}

const visibleLesson = async (id, requester) => ({
  $and: [{ _id: id }, await lessonScope(requester)],
});

export const canSeeLesson = async (id, requester) =>
  Boolean(await Lesson.exists(await visibleLesson(id, requester)));

/**
 * Load a lesson the requester may see, or throw 404. What a teacher or admin
 * can see is also what they can edit, so staff-only routes use this too.
 */
export async function findVisibleLesson(id, requester) {
  const lesson = await Lesson.findOne(await visibleLesson(id, requester));
  if (!lesson) throw notFound();
  return lesson;
}

const isActiveSubject = (id) => Subject.exists({ _id: id, isArchived: false });

const invalidField = (path, message) =>
  new AppError('Please check the submitted fields.', {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    details: [{ path, message }],
  });

async function assertUsableSubject(subjectId) {
  if (await isActiveSubject(subjectId)) return;
  throw invalidField('subjectId', 'Choose an active subject.');
}

/** Lessons are assigned only to classes of their own teacher, also by admins. */
async function assertUsableClasses(teacherId, classIds) {
  if (classIds.length === 0 || (await areActiveClassesOf(teacherId, classIds))) return;
  throw invalidField('classIds', "Choose active classes of the lesson's teacher.");
}

function assertPublishable(content) {
  if (!hasContent(content)) {
    throw AppError.conflict('LESSON_INCOMPLETE', 'A published lesson needs some content.');
  }
}

/** Tell the students of these classes, or everyone without classes, about a lesson. */
const notifyPublished = ({ id, title }, classIds) =>
  notifyStudents({ classIds, type: 'lesson_published', targetId: id, title });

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
  return toStaffLesson(await lesson.populate(REFERENCES));
}

export async function listLessons(query, requester) {
  const { page, limit, q, subjectId, teacherId, type, status, sort } = query;
  const conditions = [
    // Archived lessons are listed only when asked for.
    { status: status ?? { $ne: 'archived' } },
    // Combined with $and so a filter can only narrow the scope, never replace it.
    await lessonScope(requester),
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
  return buildPage({ items: lessons.map(summaryFor(requester)), total, page, limit });
}

export async function getLesson(id, requester) {
  const lesson = await Lesson.findOne(await visibleLesson(id, requester))
    .populate(REFERENCES)
    .lean();
  if (!lesson) throw notFound();
  return { ...summaryFor(requester)(lesson), content: lesson.content };
}

export async function createLesson(input, context) {
  await assertUsableSubject(input.subjectId);
  await assertUsableClasses(context.actor.id, input.classIds);
  const lesson = new Lesson({
    ...input,
    content: sanitizeLessonHtml(input.content),
    teacherId: context.actor.id,
  });
  return saveLesson(lesson, 'lesson.created', context);
}

export async function updateLesson(id, changes, context) {
  const lesson = await findVisibleLesson(id, context.actor);
  if (lesson.status === 'archived') {
    throw AppError.conflict('LESSON_ARCHIVED', 'Restore this lesson before editing it.');
  }
  // An unchanged subject stays valid even if it has since been archived.
  if (changes.subjectId && changes.subjectId.toLowerCase() !== String(lesson.subjectId)) {
    await assertUsableSubject(changes.subjectId);
  }
  // Classes that get the lesson by this change; an empty list means everyone.
  let newAudience = null;
  if (changes.classIds) {
    // Classes it already has stay valid even if they have since been archived.
    const current = new Set(lesson.classIds.map(String));
    const added = changes.classIds.filter((classId) => !current.has(classId));
    await assertUsableClasses(lesson.teacherId, added);
    const opened = changes.classIds.length === 0 && current.size > 0;
    // From everyone to some classes, nobody gains the lesson.
    if (opened || (added.length > 0 && current.size > 0)) newAudience = added;
  }
  lesson.set(changes);
  if (changes.content !== undefined) {
    lesson.content = sanitizeLessonHtml(changes.content);
    if (lesson.status === 'published') assertPublishable(lesson.content);
  }
  const saved = await saveLesson(lesson, 'lesson.updated', context, {
    fields: Object.keys(changes),
  });
  if (newAudience && saved.status === 'published') await notifyPublished(saved, newAudience);
  return saved;
}

const ACTIONS = {
  publish: 'lesson.published',
  unpublish: 'lesson.unpublished',
  archive: 'lesson.archived',
  restore: 'lesson.restored',
};

export async function changeLessonStatus(id, transition, context) {
  const lesson = await findVisibleLesson(id, context.actor);
  const changed = await applyTransition(lesson, transition, {
    noun: 'lesson',
    async assertPublishable() {
      assertPublishable(lesson.content);
      if (!(await isActiveSubject(lesson.subjectId))) {
        throw AppError.conflict(
          'SUBJECT_ARCHIVED',
          'Move this lesson to an active subject to publish it.',
        );
      }
    },
  });
  if (!changed) return toStaffLesson(await lesson.populate(REFERENCES));
  const saved = await saveLesson(lesson, ACTIONS[transition], context);
  if (transition === 'publish') {
    await notifyPublished(
      saved,
      saved.classes.map((item) => item.id),
    );
  }
  return saved;
}
