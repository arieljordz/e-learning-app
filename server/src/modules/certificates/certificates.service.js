import { AppError } from '../../utils/AppError.js';
import { visibilityScope } from '../../utils/contentStatus.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { finalizeOverdueFor } from '../attempts/finalize.js';
import { Attempt } from '../attempts/attempt.model.js';
import { Quiz } from '../quizzes/quiz.model.js';

const STUDENT = { path: 'studentId', select: 'firstName lastName' };
const FIELDS = 'studentId quizId quizSnapshot result.percentage gradedAt submittedAt expiresAt';

/** A certificate is a passed attempt at a quiz that gave them when it started (P-44). */
const EARNED = { 'quizSnapshot.certificate': { $exists: true }, 'result.passed': true };

/** `studentId` must be populated. The name is the current one, so corrections apply. */
const toCertificate = (attempt) => ({
  id: String(attempt._id),
  studentName: attempt.studentId
    ? `${attempt.studentId.firstName} ${attempt.studentId.lastName}`
    : 'Former student',
  quizTitle: attempt.quizSnapshot.title,
  lessonTitle: attempt.quizSnapshot.certificate.lessonTitle,
  teacherName: attempt.quizSnapshot.certificate.teacherName,
  percentage: attempt.result.percentage,
  earnedAt: attempt.gradedAt ?? attempt.submittedAt ?? attempt.expiresAt,
});

/** The student's own certificates, newest first. */
export async function listCertificates({ page, limit }, student) {
  await finalizeOverdueFor(student.id);
  const filter = { studentId: student.id, ...EARNED };
  const [attempts, total] = await Promise.all([
    Attempt.find(filter)
      .select(FIELDS)
      .sort({ startedAt: -1, _id: -1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .populate(STUDENT)
      .lean(),
    Attempt.countDocuments(filter),
  ]);
  return buildPage({ items: attempts.map(toCertificate), total, page, limit });
}

/** For the student who earned it, the quiz's teacher, and admins; 404 for anyone else. */
export async function getCertificate(id, requester) {
  const isStudent = requester.role === 'student';
  const attempt = await Attempt.findOne({
    _id: id,
    ...EARNED,
    ...(isStudent && { studentId: requester.id }),
  })
    .select(FIELDS)
    .populate(STUDENT)
    .lean();
  const allowed =
    attempt &&
    (isStudent ||
      (await Quiz.exists({ $and: [{ _id: attempt.quizId }, visibilityScope(requester)] })));
  if (!allowed) throw AppError.notFound('Certificate not found.');
  return toCertificate(attempt);
}
