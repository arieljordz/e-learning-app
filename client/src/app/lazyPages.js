import { lazy } from 'react';

// Loaded on demand, so students never download the editor or the admin screens.
export const UsersPage = lazy(() => import('../features/users/UsersPage.jsx'));
export const ActivityPage = lazy(() => import('../features/audit/ActivityPage.jsx'));
export const BackupPage = lazy(() => import('../features/backup/BackupPage.jsx'));
export const SubjectsPage = lazy(() => import('../features/subjects/SubjectsPage.jsx'));
export const ClassesPage = lazy(() => import('../features/classes/ClassesPage.jsx'));
export const ClassPage = lazy(() => import('../features/classes/ClassPage.jsx'));
export const LessonsPage = lazy(() => import('../features/lessons/LessonsPage.jsx'));
export const LessonEditorPage = lazy(() => import('../features/lessons/LessonEditorPage.jsx'));
export const LessonPreviewPage = lazy(() => import('../features/lessons/LessonPreviewPage.jsx'));
export const QuizzesPage = lazy(() => import('../features/quizzes/QuizzesPage.jsx'));
export const QuizEditorPage = lazy(() => import('../features/quizzes/QuizEditorPage.jsx'));
export const QuizPreviewPage = lazy(() => import('../features/quizzes/QuizPreviewPage.jsx'));
export const QuestionBanksPage = lazy(
  () => import('../features/questionBanks/QuestionBanksPage.jsx'),
);
export const QuestionBankPage = lazy(
  () => import('../features/questionBanks/QuestionBankPage.jsx'),
);
export const StudentLessonsPage = lazy(() => import('../features/lessons/StudentLessonsPage.jsx'));
export const StudentLessonPage = lazy(() => import('../features/lessons/StudentLessonPage.jsx'));
export const QuizIntroPage = lazy(() => import('../features/attempts/QuizIntroPage.jsx'));
export const AttemptPage = lazy(() => import('../features/attempts/AttemptPage.jsx'));
export const MyResultsPage = lazy(() => import('../features/results/MyResultsPage.jsx'));
export const AlertsPage = lazy(() => import('../features/notifications/AlertsPage.jsx'));
export const CertificatePage = lazy(() => import('../features/certificates/CertificatePage.jsx'));
export const MyCertificatesPage = lazy(
  () => import('../features/certificates/MyCertificatesPage.jsx'),
);
export const AchievementsPage = lazy(() => import('../features/achievements/AchievementsPage.jsx'));
export const LeaderboardPage = lazy(() => import('../features/achievements/LeaderboardPage.jsx'));
export const ClassAnalyticsPage = lazy(
  () => import('../features/analytics/ClassAnalyticsPage.jsx'),
);
export const QuizAnalyticsPage = lazy(() => import('../features/analytics/QuizAnalyticsPage.jsx'));
export const ResultsPage = lazy(() => import('../features/results/ResultsPage.jsx'));
export const ResultDetailPage = lazy(() => import('../features/results/ResultDetailPage.jsx'));
