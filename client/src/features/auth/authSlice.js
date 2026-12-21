import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import * as authService from '../../services/authService.js';

/**
 * Session state shared across the app. Tokens are never stored here or in
 * localStorage; they live in HTTP-only cookies set by the API.
 */
const initialState = {
  user: null, // { id, firstName, lastName, email, role, mustChangePassword, ... }
  status: 'idle', // 'idle' | 'loading' | 'authenticated' | 'unauthenticated'
  notice: null, // 'expired' | 'inactive' | 'signed_out' | null: shown on the login page
};

/** Restore the session on app start (cookie-based; may silently refresh). */
export const initSession = createAsyncThunk('auth/initSession', () =>
  authService.fetchCurrentUser(),
);

export const signIn = createAsyncThunk('auth/signIn', (credentials, { rejectWithValue }) =>
  authService
    .login(credentials)
    .catch((error) =>
      rejectWithValue({ code: error.code, message: error.message, details: error.details }),
    ),
);

export const signOut = createAsyncThunk('auth/signOut', async () => {
  try {
    await authService.logout();
  } catch {
    // Signing out locally must succeed even if the API is unreachable.
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    /** The API reported the session can't continue (expired or account inactive). */
    sessionEnded(state, action) {
      if (state.status === 'authenticated') state.notice = action.payload ?? 'expired';
      state.user = null;
      state.status = 'unauthenticated';
    },
    /** Replace the cached user after a profile or password change. */
    userUpdated(state, action) {
      state.user = action.payload;
    },
    noticeDismissed(state) {
      state.notice = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(initSession.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(initSession.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = 'authenticated';
      })
      .addCase(initSession.rejected, (state) => {
        state.user = null;
        state.status = 'unauthenticated';
      })
      .addCase(signIn.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = 'authenticated';
        state.notice = null;
      })
      .addCase(signOut.fulfilled, (state) => {
        state.user = null;
        state.status = 'unauthenticated';
        state.notice = 'signed_out';
      });
  },
});

export const { sessionEnded, userUpdated, noticeDismissed } = authSlice.actions;

export const selectCurrentUser = (state) => state.auth.user;
export const selectAuthStatus = (state) => state.auth.status;
export const selectAuthNotice = (state) => state.auth.notice;

export default authSlice.reducer;
