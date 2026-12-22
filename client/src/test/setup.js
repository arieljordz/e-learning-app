import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// Every signed-in page asks for the unread count. Plain functions, so resetting
// mocks doesn't break them; tests about alerts mock this module themselves.
vi.mock('../services/notificationsService.js', () => ({
  getUnreadCount: async () => 0,
  listNotifications: async () => {
    throw new Error('Mock notificationsService.js in this test.');
  },
  markRead: async () => 0,
  markAllRead: async () => 0,
}));

// The first render in a file can take over the default second on a busy machine.
configure({ asyncUtilTimeout: 3000 });

afterEach(() => {
  cleanup();
});
