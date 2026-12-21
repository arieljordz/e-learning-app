import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router';
import { store } from './store.js';
import { router } from './router.jsx';

export default function App() {
  return (
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  );
}
