import { createBrowserRouter } from 'react-router';
import PublicLayout from '../layouts/PublicLayout.jsx';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import RequireAuth, { CHANGE_PASSWORD_PATH } from '../features/auth/RequireAuth.jsx';
import UsersPage from '../features/users/UsersPage.jsx';
import ActivityPage from '../features/audit/ActivityPage.jsx';
import HomePage from '../pages/HomePage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import ChangePasswordPage from '../pages/ChangePasswordPage.jsx';
import ProfilePage from '../pages/ProfilePage.jsx';
import RoleDashboardPage from '../pages/RoleDashboardPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import RouteErrorPage from '../pages/RouteErrorPage.jsx';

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
          { path: 'login', element: <LoginPage /> },
          {
            element: <RequireAuth />,
            children: [{ path: CHANGE_PASSWORD_PATH, element: <ChangePasswordPage /> }],
          },
        ],
      },
      roleArea('admin', [
        { path: 'users', element: <UsersPage /> },
        { path: 'activity', element: <ActivityPage /> },
      ]),
      roleArea('teacher'),
      roleArea('student'),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
