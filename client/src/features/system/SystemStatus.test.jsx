import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SystemStatus from './SystemStatus.jsx';
import { fetchHealth } from '../../services/healthService.js';
import { ApiError } from '../../services/apiClient.js';

vi.mock('../../services/healthService.js', () => ({ fetchHealth: vi.fn() }));

const report = (reachable) => ({
  status: reachable ? 'ok' : 'degraded',
  version: '0.1.0',
  uptimeSeconds: 5,
  timestamp: new Date().toISOString(),
  database: { state: reachable ? 'connected' : 'disconnected', reachable },
});

describe('SystemStatus', () => {
  beforeEach(() => vi.mocked(fetchHealth).mockReset());

  it('shows a loading state, then a healthy report', async () => {
    vi.mocked(fetchHealth).mockResolvedValue(report(true));
    render(<SystemStatus />);

    expect(screen.getByRole('status')).toHaveTextContent(/checking api status/i);
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.getByText('0.1.0')).toBeInTheDocument();
  });

  it('shows a degraded database state', async () => {
    vi.mocked(fetchHealth).mockResolvedValue(report(false));
    render(<SystemStatus />);

    expect(await screen.findByText('Unavailable (disconnected)')).toBeInTheDocument();
  });

  it('shows an error alert when the API is unreachable and recovers on refresh', async () => {
    vi.mocked(fetchHealth)
      .mockRejectedValueOnce(new ApiError({ message: 'Unable to reach the server.' }))
      .mockResolvedValueOnce(report(true));
    render(<SystemStatus />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);

    await userEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(fetchHealth).toHaveBeenCalledTimes(2);
  });
});
