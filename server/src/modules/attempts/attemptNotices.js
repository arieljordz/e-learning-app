import { findNewBadges } from '../achievements/badges.service.js';
import { notifyUser, safely } from '../notifications/notifications.service.js';
import { Quiz } from '../quizzes/quiz.model.js';

/** Whether this attempt earned a certificate (P-44). */
export const hasCertificate = ({ quizSnapshot, result }) =>
  Boolean(quizSnapshot.certificate && result?.passed);

const notifyStudent = (attempt, type, title = attempt.quizSnapshot.title) =>
  notifyUser({
    userId: attempt.studentId,
    type,
    targetId: attempt._id,
    title,
  });

/** For a final score: the badges and the certificate it earned. */
async function notifyEarned(attempt) {
  await safely('badge_earned', async () => {
    const names = await findNewBadges(attempt);
    if (names.length > 0) await notifyStudent(attempt, 'badge_earned', names.join(', '));
  });
  if (hasCertificate(attempt)) await notifyStudent(attempt, 'certificate_earned');
}

/** After an attempt was closed: essays go to the teacher, what was earned to the student. */
export async function notifyFinished(attempt) {
  if (!attempt.result.needsGrading) {
    await notifyEarned(attempt);
    return;
  }
  await safely('grading_needed', async () => {
    const quiz = await Quiz.findById(attempt.quizId).select('teacherId').lean();
    // About the quiz, so a whole class submitting is one notification.
    await notifyUser({
      userId: quiz.teacherId,
      type: 'grading_needed',
      targetId: attempt.quizId,
      title: attempt.quizSnapshot.title,
    });
  });
}

/** After the teacher graded the essays of an attempt. */
export async function notifyGraded(attempt) {
  await notifyStudent(attempt, 'quiz_graded');
  await notifyEarned(attempt);
}
