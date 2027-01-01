import { Router } from 'express';
import { createPasswordLimiters } from '../middleware/passwordLimiters.js';
import { healthRouter } from '../modules/health/health.routes.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createUsersRouter } from '../modules/users/users.routes.js';
import { createClassesRouter } from '../modules/classes/classes.routes.js';
import { createMediaRouter } from '../modules/media/media.routes.js';
import { createSubjectsRouter } from '../modules/subjects/subjects.routes.js';
import { createLessonsRouter } from '../modules/lessons/lessons.routes.js';
import {
  createLessonQuizzesRouter,
  createQuizzesRouter,
} from '../modules/quizzes/quizzes.routes.js';
import {
  createAttemptLimitRouter,
  createAttemptsRouter,
  createQuizAttemptsRouter,
} from '../modules/attempts/attempts.routes.js';
import {
  createAttemptResultRouter,
  createTeacherReportsRouter,
} from '../modules/reports/reports.routes.js';
import { createCertificatesRouter } from '../modules/certificates/certificates.routes.js';
import { createNotificationsRouter } from '../modules/notifications/notifications.routes.js';
import {
  createAchievementsRouter,
  createLeaderboardRouter,
} from '../modules/achievements/achievements.routes.js';
import { createQuestionBanksRouter } from '../modules/questionBanks/questionBanks.routes.js';
import { createAuditRouter } from '../modules/audit/audit.routes.js';
import { createBackupRouter } from '../modules/backup/backup.routes.js';

/**
 * Version 1 API router, mounted at /api/v1. Routers are built per app
 * instance so each gets its own config and rate-limit state.
 */
export function createApiV1Router(config) {
  const router = Router();
  const passwordLimiters = createPasswordLimiters(config);

  router.use('/health', healthRouter);
  router.use('/auth', createAuthRouter(config, { passwordLimiters }));
  router.use('/users', createUsersRouter(config));
  // Nested routes come first; the parent router would authenticate them a second time.
  router.use('/classes/:id/leaderboard', createLeaderboardRouter(config));
  router.use('/classes', createClassesRouter(config));
  router.use('/subjects', createSubjectsRouter(config));
  router.use('/lessons/:lessonId/quizzes', createLessonQuizzesRouter(config));
  router.use('/lessons', createLessonsRouter(config));
  router.use('/media', createMediaRouter(config));
  router.use('/quizzes/:quizId/attempts', createQuizAttemptsRouter(config));
  router.use('/quizzes', createQuizzesRouter(config));
  router.use('/attempts/:id/result', createAttemptResultRouter(config));
  router.use('/attempts', createAttemptsRouter(config));
  router.use(
    '/teacher/quizzes/:quizId/students/:studentId/attempts',
    createAttemptLimitRouter(config),
  );
  router.use('/teacher', createTeacherReportsRouter(config));
  router.use('/certificates', createCertificatesRouter(config));
  router.use('/question-banks', createQuestionBanksRouter(config));
  router.use('/achievements', createAchievementsRouter(config));
  router.use('/notifications', createNotificationsRouter(config));
  router.use('/audit-logs', createAuditRouter(config));
  router.use('/backup', createBackupRouter(config, { passwordLimiters }));

  return router;
}
