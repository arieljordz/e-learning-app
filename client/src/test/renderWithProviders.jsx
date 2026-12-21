import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { createStore } from '../app/store.js';
import { routes } from '../app/router.jsx';

/** Render the real route table at `path` with a fresh store. */
export function renderRoute(path = '/', { store = createStore() } = {}) {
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
