import { notifyUser, safely } from '../notifications/notifications.service.js';
import { Quiz } from '../quizzes/quiz.model.js';

/** Whether this attempt earned a certificate (P-44). */
export const hasCertificate = ({ quizSnapshot, result }) =>
  Boolean(quizSnapshot.certificate && result?.passed);

const notifyStudent = (attempt, type) =>
  notifyUser({
    userId: attempt.studentId,
    type,
    targetId: attempt._id,
    title: attempt.quizSnapshot.title,
  });

/** After an attempt was closed: essays go to the teacher, a certificate to the student. */
export async function notifyFinished(attempt) {
  if (hasCertificate(attempt)) await notifyStudent(attempt, 'certificate_earned');
  if (!attempt.result.needsGrading) return;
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
  if (hasCertificate(attempt)) await notifyStudent(attempt, 'certificate_earned');
}
