import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { createStore } from '../app/store.js';
import { routes } from '../app/router.jsx';

let idCounter = 0;

/** Build a user DTO like the API returns. */
export function makeUser(overrides = {}) {
  idCounter += 1;
  return {
    id: `64b7f0c2a1b2c3d4e5f6${String(idCounter).padStart(4, '0')}`,
    firstName: 'Test',
    lastName: `User${idCounter}`,
    email: `user${idCounter}@example.test`,
    role: 'student',
    isActive: true,
    mustChangePassword: false,
    lastLoginAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

/** Preloaded auth state: signed in as `user`, or signed out when null. */
export function authState(user = null) {
  return {
    auth: { user, status: user ? 'authenticated' : 'unauthenticated', notice: null },
  };
}

/** Render the real route table at `path` with a fresh store. */
export function renderRoute(
  path = '/',
  { user = null, store = createStore(authState(user)) } = {},
) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return {
    store,
    router,
    ...render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    ),
  };
}

/** Render a single component with a store (and a router for Link/NavLink). */
export function renderWithStore(ui, { user = null, store = createStore(authState(user)) } = {}) {
  const router = createMemoryRouter([{ path: '*', element: ui }]);
  return {
    store,
    ...render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    ),
  };
}
