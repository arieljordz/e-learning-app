import { AppError } from '../../utils/AppError.js';
import { visibilityScope } from '../../utils/contentStatus.js';
import { toPersonRef } from '../../utils/dto.js';
import { finalizeOverdueFor } from '../attempts/finalize.js';
import { Class } from '../classes/class.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { User } from '../users/user.model.js';
import { evaluateBadges } from './badges.js';
import { findScoredAttempts } from './badges.service.js';
import { findBestScores, sumPoints, toPoints } from './bestScores.js';

/** How many names students see. */
const TOP = 10;

/** The student's own points and badges, and the leaderboards of their classes. */
export async function getAchievements(student) {
  await finalizeOverdueFor(student.id);
  const [attempts, classes, user] = await Promise.all([
    findScoredAttempts(student.id),
    Class.find({ studentIds: student.id, isArchived: false, hasLeaderboard: true })
      .select('name section')
      .sort({ name: 1, section: 1 })
      .lean(),
    User.findById(student.id).select('showOnLeaderboards').lean(),
  ]);
  const best = new Map();
  for (const { quizId, result } of attempts) {
    const id = String(quizId);
    best.set(id, Math.max(best.get(id) ?? 0, result.percentage));
  }
  return {
    points: [...best.values()].reduce((sum, percentage) => sum + toPoints(percentage), 0),
    quizCount: best.size,
    badges: evaluateBadges(attempts),
    leaderboards: classes.map(({ _id, name, section }) => ({ id: String(_id), name, section })),
    showOnLeaderboards: user.showOnLeaderboards ?? false,
  };
}

/** Equal points share a place, and the next place is skipped: 1, 2, 2, 4. */
function rank(rows) {
  rows.sort((a, b) => b.points - a.points || a.student.name.localeCompare(b.student.name));
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    row.rank = previous?.points === row.points ? previous.rank : index + 1;
  });
  return rows;
}

/**
 * Points of a class in the quizzes of its teacher. Only students who chose to
 * be shown appear, and only they see the others (P-47).
 */
export async function getLeaderboard(classId, requester) {
  const isStudent = requester.role === 'student';
  const item = await Class.findOne({
    $and: [
      { _id: classId },
      isStudent
        ? { studentIds: requester.id, isArchived: false, hasLeaderboard: true }
        : visibilityScope(requester),
    ],
  }).lean();
  if (!item) throw AppError.notFound('Leaderboard not found.');

  if (isStudent) await finalizeOverdueFor(requester.id);
  const [students, quizIds] = await Promise.all([
    User.find({ _id: { $in: item.studentIds }, isActive: true, showOnLeaderboards: true })
      .select('firstName lastName')
      .lean(),
    Quiz.distinct('_id', { teacherId: item.teacherId }),
  ]);
  const isShown = !isStudent || students.some(({ _id }) => String(_id) === requester.id);
  const own = item.studentIds.filter((id) => String(id) === requester.id);
  const points = sumPoints(
    await findBestScores({
      quizId: { $in: quizIds },
      studentId: { $in: isShown ? students.map(({ _id }) => _id) : own },
    }),
  );

  const rows = isShown
    ? rank(
        students.map((student) => ({
          student: toPersonRef(student),
          points: points.get(String(student._id)) ?? 0,
          isMe: String(student._id) === requester.id,
        })),
      )
    : [];
  return {
    class: { id: String(item._id), name: item.name, section: item.section },
    hasLeaderboard: item.hasLeaderboard ?? false,
    isShown,
    shownCount: isShown ? rows.length : null,
    // Names only, without ids.
    entries: rows
      .filter(({ isMe }, index) => !isStudent || index < TOP || isMe)
      .map(({ student, ...row }) => ({ ...row, name: student.name })),
    ownPoints: isStudent ? (points.get(requester.id) ?? 0) : null,
  };
}
