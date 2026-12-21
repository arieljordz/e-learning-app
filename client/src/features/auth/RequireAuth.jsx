import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router';
import FullPageSpinner from '../../components/ui/FullPageSpinner.jsx';
import { selectAuthStatus, selectCurrentUser } from './authSlice.js';
import { homePathFor } from './roles.js';

export const CHANGE_PASSWORD_PATH = '/change-password';

/**
 * Route guard. UX only: the API enforces every permission server-side.
 * - Unauthenticated users go to /login (and come back afterwards).
 * - Users with a temporary password must change it first.
 * - Users in the wrong role area are sent to their own home.
 * @param {{ roles?: string[] }} props
 */
export default function RequireAuth({ roles }) {
  const status = useSelector(selectAuthStatus);
  const user = useSelector(selectCurrentUser);
  const location = useLocation();

  if (status === 'idle' || status === 'loading') {
    return <FullPageSpinner label="Loading your session" />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user.mustChangePassword && location.pathname !== CHANGE_PASSWORD_PATH) {
    return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to={homePathFor(user.role)} replace />;
  }

  return <Outlet />;
}
