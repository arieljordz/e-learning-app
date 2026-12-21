import { createBrowserRouter } from 'react-router';
import PublicLayout from '../layouts/PublicLayout.jsx';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import HomePage from '../pages/HomePage.jsx';
import RoleDashboardPage from '../pages/RoleDashboardPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import RouteErrorPage from '../pages/RouteErrorPage.jsx';

/**
 * Route table. Role guards arrive with authentication in Phase 2; they are a
 * UX convenience only, since the API enforces every permission server-side.
 */
export const routes = [
  {
    element: <PublicLayout />,
    errorElement: <RouteErrorPage />,
    children: [{ index: true, element: <HomePage /> }],
  },
  ...['admin', 'teacher', 'student'].map((role) => ({
    path: `/${role}`,
    element: <DashboardLayout role={role} />,
    errorElement: <RouteErrorPage />,
    children: [{ index: true, element: <RoleDashboardPage role={role} /> }],
  })),
  { path: '*', element: <NotFoundPage /> },
];

export const router = createBrowserRouter(routes);
