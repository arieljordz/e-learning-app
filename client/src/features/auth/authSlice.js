import { createSlice } from '@reduxjs/toolkit';

/**
 * Session state. Phase 2 adds login/logout/me thunks. Tokens are never stored
 * here or in localStorage; they live in an HTTP-only cookie set by the API.
 */
const initialState = {
  user: null, // { id, firstName, lastName, email, role }
  status: 'idle', // 'idle' | 'loading' | 'authenticated' | 'unauthenticated'
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionCleared(state) {
      state.user = null;
      state.status = 'unauthenticated';
    },
  },
});

export const { sessionCleared } = authSlice.actions;
export const selectCurrentUser = (state) => state.auth.user;
export default authSlice.reducer;
