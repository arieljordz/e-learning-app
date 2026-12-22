import { AppError } from '../../utils/AppError.js';
import { toPersonRef } from '../../utils/dto.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { escapeRegex } from '../../utils/validators.js';
import { recordAudit } from '../audit/audit.service.js';
import { User } from '../users/user.model.js';
import { Class, MAX_STUDENTS } from './class.model.js';

const TEACHER = { path: 'teacherId', select: 'firstName lastName' };
const STUDENTS = {
  path: 'studentIds',
  select: 'firstName lastName isActive',
  options: { sort: { lastName: 1, firstName: 1 }, collation: { locale: 'en', strength: 2 } },
};
const ACTIVE_STUDENT = { role: 'student', isActive: true };

const notFound = () => AppError.notFound('Class not found.');

/** What students see of a class. Classmates are not included (P-38). */
const toStudentClass = (item) => ({
  id: String(item._id),
  name: item.name,
  section: item.section,
  teacher: toPersonRef(item.teacherId),
  // Missing on classes older than leaderboards.
  hasLeaderboard: item.hasLeaderboard ?? false,
});

const toStaffClassSummary = (item) => ({
  ...toStudentClass(item),
  studentCount: item.studentIds.length,
  isArchived: item.isArchived,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

/** Needs populated students. Names only, never email addresses (P-30). */
const toStaffClass = (item) => ({
  ...toStaffClassSummary(item),
  students: item.studentIds.map((student) => ({
    ...toPersonRef(student),
    isActive: student.isActive,
  })),
});

/** Classes a user may see. Anything else is reported as 404. */
function scopeOf({ id, role }) {
  if (role === 'admin') return {};
  if (role === 'teacher') return { teacherId: id };
  return { studentIds: id, isArchived: false };
}

/** Load a class the staff member may manage. */
async function findManagedClass(id, actor) {
  const item = await Class.findOne({ $and: [{ _id: id }, scopeOf(actor)] });
  if (!item) throw notFound();
  return item;
}

function assertNotArchived(item) {
  if (item.isArchived) {
    throw AppError.conflict('CLASS_ARCHIVED', 'Restore this class before changing it.');
  }
}

const loadStaffClass = async (id) =>
  toStaffClass(await Class.findById(id).populate([TEACHER, STUDENTS]).lean());

async function saveClass(item) {
  try {
    await item.save();
  } catch (error) {
    if (error?.code !== 11000) throw error;
    throw AppError.conflict(
      'CLASS_NAME_TAKEN',
      'There is already an active class with this name and section.',
    );
  }
}

const audit = (action, item, { actor, ip }, metadata = {}) =>
  recordAudit({
    actorId: actor.id,
    action,
    targetType: 'class',
    targetId: item._id,
    metadata: { title: [item.name, item.section].filter(Boolean).join(', '), ...metadata },
    ip,
  });

/** Ids of the active classes a student is in. */
export const findStudentClassIds = (studentId) =>
  Class.distinct('_id', scopeOf({ id: studentId, role: 'student' }));

/** Whether every id is an active class of this teacher. */
export async function areActiveClassesOf(teacherId, ids) {
  const count = await Class.countDocuments({ _id: { $in: ids }, teacherId, isArchived: false });
  return count === ids.length;
}

export async function listClasses({ page, limit, q, status, teacherId }, requester) {
  const conditions = [scopeOf(requester)];
  if (requester.role !== 'student') conditions.push({ isArchived: status === 'archived' });
  if (teacherId) conditions.push({ teacherId });
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    conditions.push({ $or: [{ name: pattern }, { section: pattern }] });
  }
  const filter = { $and: conditions };

  const [items, total] = await Promise.all([
    Class.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort({ name: 1, section: 1, _id: 1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .populate(TEACHER)
      .lean(),
    Class.countDocuments(filter),
  ]);
  const toDTO = requester.role === 'student' ? toStudentClass : toStaffClassSummary;
  return buildPage({ items: items.map(toDTO), total, page, limit });
}

export async function getClass(id, requester) {
  if (requester.role !== 'student') {
    const { _id } = await findManagedClass(id, requester);
    return loadStaffClass(_id);
  }
  const item = await Class.findOne({ $and: [{ _id: id }, scopeOf(requester)] })
    .populate(TEACHER)
    .lean();
  if (!item) throw notFound();
  return toStudentClass(item);
}

export async function createClass(input, context) {
  const item = new Class({ ...input, teacherId: context.actor.id });
  await saveClass(item);
  await audit('class.created', item, context);
  return loadStaffClass(item._id);
}

export async function updateClass(id, changes, context) {
  const item = await findManagedClass(id, context.actor);
  assertNotArchived(item);
  item.set(changes);
  await saveClass(item);
  await audit('class.updated', item, context, { fields: Object.keys(changes) });
  return loadStaffClass(item._id);
}

/** Archive (soft delete, P-06) or restore. The students stay enrolled. */
export async function setClassArchived(id, isArchived, context) {
  const item = await findManagedClass(id, context.actor);
  if (item.isArchived !== isArchived) {
    item.isArchived = isArchived;
    await saveClass(item);
    await audit(isArchived ? 'class.archived' : 'class.restored', item, context);
  }
  return loadStaffClass(item._id);
}

/**
 * Active students who are not in the class yet. Every word of the search must
 * be in the name; a complete email address also finds its owner, to tell apart
 * students with the same name.
 */
export async function listCandidates(id, { page, limit, q }, actor) {
  const { studentIds } = await findManagedClass(id, actor);
  const filter = { ...ACTIVE_STUDENT, _id: { $nin: studentIds } };
  if (q) {
    const inName = q.split(/\s+/).map((word) => {
      const pattern = new RegExp(escapeRegex(word), 'i');
      return { $or: [{ firstName: pattern }, { lastName: pattern }] };
    });
    filter.$or = [{ $and: inName }, { email: q.toLowerCase() }];
  }

  const [students, total] = await Promise.all([
    User.find(filter)
      .select('firstName lastName')
      .collation({ locale: 'en', strength: 2 })
      .sort({ lastName: 1, firstName: 1, _id: 1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  return buildPage({ items: students.map(toPersonRef), total, page, limit });
}

/** Enroll students. Those already in the class are left as they are. */
export async function addStudents(id, studentIds, context) {
  const item = await findManagedClass(id, context.actor);
  assertNotArchived(item);

  const requested = new Set(studentIds.map((studentId) => studentId.toLowerCase()));
  const students = await User.find({ ...ACTIVE_STUDENT, _id: { $in: [...requested] } })
    .select('_id')
    .lean();
  if (students.length !== requested.size) {
    throw new AppError('Please check the submitted fields.', {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      details: [{ path: 'studentIds', message: 'Choose active students only.' }],
    });
  }

  const ids = students.map(({ _id }) => _id);
  // One atomic write, so simultaneous changes can't lose a student or pass the limit.
  const before = await Class.findOneAndUpdate(
    {
      _id: item._id,
      isArchived: false,
      $expr: { $lte: [{ $size: { $setUnion: ['$studentIds', ids] } }, MAX_STUDENTS] },
    },
    { $addToSet: { studentIds: { $each: ids } } },
    { returnDocument: 'before' },
  ).lean();
  if (!before) {
    throw AppError.conflict('CLASS_FULL', `A class can have at most ${MAX_STUDENTS} students.`);
  }

  const enrolled = new Set(before.studentIds.map(String));
  const added = ids.map(String).filter((studentId) => !enrolled.has(studentId));
  if (added.length > 0) await audit('class.students_added', item, context, { studentIds: added });
  return loadStaffClass(item._id);
}

/** Remove a student. Their attempts and results are kept. */
export async function removeStudent(id, studentId, context) {
  const item = await findManagedClass(id, context.actor);
  assertNotArchived(item);
  const { modifiedCount } = await Class.updateOne(
    { _id: item._id, studentIds: studentId },
    { $pull: { studentIds: studentId } },
  );
  if (modifiedCount > 0) {
    await audit('class.student_removed', item, context, { studentIds: [studentId.toLowerCase()] });
  }
  return loadStaffClass(item._id);
}
