import { createBrowserRouter } from 'react-router';
import PublicLayout from '../layouts/PublicLayout.jsx';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import RequireAuth, { CHANGE_PASSWORD_PATH } from '../features/auth/RequireAuth.jsx';
import {
  UsersPage,
  ActivityPage,
  BackupPage,
  SubjectsPage,
  ClassesPage,
  ClassPage,
  LessonsPage,
  LessonEditorPage,
  LessonPreviewPage,
  QuizzesPage,
  QuizEditorPage,
  QuizPreviewPage,
  StudentLessonsPage,
  StudentLessonPage,
  QuizIntroPage,
  AttemptPage,
  MyResultsPage,
  ResultsPage,
  ResultDetailPage,
  AlertsPage,
  CertificatePage,
  MyCertificatesPage,
  AchievementsPage,
  LeaderboardPage,
  ClassAnalyticsPage,
  QuizAnalyticsPage,
  QuestionBanksPage,
  QuestionBankPage,
} from './lazyPages.js';
import HomePage from '../pages/HomePage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import ChangePasswordPage from '../pages/ChangePasswordPage.jsx';
import ProfilePage from '../pages/ProfilePage.jsx';
import RoleDashboardPage from '../pages/RoleDashboardPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import RouteErrorPage from '../pages/RouteErrorPage.jsx';

/** Class, subject, lesson, and quiz management and results, shared by teachers and admins. */
const contentRoutes = [
  { path: 'classes', element: <ClassesPage /> },
  { path: 'classes/:id', element: <ClassPage /> },
  { path: 'classes/:id/analytics', element: <ClassAnalyticsPage /> },
  { path: 'classes/:id/leaderboard', element: <LeaderboardPage /> },
  { path: 'subjects', element: <SubjectsPage /> },
  { path: 'lessons', element: <LessonsPage /> },
  { path: 'lessons/new', element: <LessonEditorPage /> },
  { path: 'lessons/:id', element: <LessonPreviewPage /> },
  { path: 'lessons/:id/edit', element: <LessonEditorPage /> },
  { path: 'quizzes', element: <QuizzesPage /> },
  { path: 'quizzes/new', element: <QuizEditorPage /> },
  { path: 'quizzes/:id', element: <QuizPreviewPage /> },
  { path: 'quizzes/:id/edit', element: <QuizEditorPage /> },
  { path: 'quizzes/:id/analytics', element: <QuizAnalyticsPage /> },
  { path: 'question-banks', element: <QuestionBanksPage /> },
  { path: 'question-banks/new', element: <QuestionBankPage /> },
  { path: 'question-banks/:id', element: <QuestionBankPage /> },
  { path: 'results', element: <ResultsPage /> },
  { path: 'results/:id', element: <ResultDetailPage /> },
];

/** Pages available in every role area, plus role-specific extras. */
function roleArea(role, extraChildren = []) {
  return {
    element: <RequireAuth roles={[role]} />,
    children: [
      {
        path: `/${role}`,
        element: <DashboardLayout role={role} />,
        children: [
          { index: true, element: <RoleDashboardPage role={role} /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'alerts', element: <AlertsPage /> },
          { path: 'certificates/:id', element: <CertificatePage /> },
          ...extraChildren,
        ],
      },
    ],
  };
}

/**
 * Route table. Guards are a UX convenience only: the API enforces every
 * permission server-side.
 */
export const routes = [
  {
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <HomePage /> },
          {
            element: <RequireAuth />,
            children: [{ path: CHANGE_PASSWORD_PATH, element: <ChangePasswordPage /> }],
          },
        ],
      },
      { path: 'login', element: <LoginPage /> },
      roleArea('admin', [
        { path: 'users', element: <UsersPage /> },
        { path: 'activity', element: <ActivityPage /> },
        { path: 'backup', element: <BackupPage /> },
        ...contentRoutes,
      ]),
      roleArea('teacher', contentRoutes),
      roleArea('student', [
        { path: 'lessons', element: <StudentLessonsPage /> },
        { path: 'lessons/:id', element: <StudentLessonPage /> },
        { path: 'quizzes/:id', element: <QuizIntroPage /> },
        { path: 'attempts/:id', element: <AttemptPage /> },
        { path: 'results', element: <MyResultsPage /> },
        { path: 'certificates', element: <MyCertificatesPage /> },
        { path: 'achievements', element: <AchievementsPage /> },
        { path: 'classes/:id/leaderboard', element: <LeaderboardPage /> },
      ]),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
