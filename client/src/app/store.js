import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice.js';

/**
 * Redux holds only genuinely shared client state (the signed-in session).
 * Page and form state stays local to components.
 */
export function createStore(preloadedState) {
  return configureStore({
    reducer: { auth: authReducer },
    preloadedState,
  });
}

export const store = createStore();
