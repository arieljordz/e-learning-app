import { useEffect } from 'react';
import { Provider, useDispatch } from 'react-redux';
import { RouterProvider } from 'react-router';
import { setSessionEndedHandler } from '../services/apiClient.js';
import { initSession, sessionEnded } from '../features/auth/authSlice.js';
import { store } from './store.js';
import { router } from './router.jsx';

// When a refresh fails or the account is deactivated, drop the local session;
// route guards then send the user to /login with an explanatory notice.
setSessionEndedHandler((reason) => store.dispatch(sessionEnded(reason)));

/** Restore the cookie-based session once on startup. */
function SessionBootstrap({ children }) {
  const dispatch = useDispatch();
  useEffect(() => {
    dispatch(initSession());
  }, [dispatch]);
  return children;
}

export default function App() {
  return (
    <Provider store={store}>
      <SessionBootstrap>
        <RouterProvider router={router} />
      </SessionBootstrap>
    </Provider>
  );
}
