import { expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import AppNotices from '../components/AppNotices.jsx';
import { apiClient } from './apiClient.js';

/** Ask the API something that is answered from the data of this restore. */
const ask = (version) =>
  act(() =>
    apiClient.get('/subjects', {
      adapter: async (config) => ({
        data: {},
        status: 200,
        config,
        headers: version ? { 'x-data-version': version } : {},
      }),
    }),
  );

it('offers to reload once a backup was restored', async () => {
  render(<AppNotices />);
  await ask('none');
  await ask(undefined);
  await ask('none');
  expect(screen.queryByText(/A backup was restored/)).toBeNull();

  await ask('65a000000000000000000001');
  expect(screen.getByText(/A backup was restored/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Reload' })).toBeVisible();
});
