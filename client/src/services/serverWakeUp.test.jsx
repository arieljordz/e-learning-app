import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppNotices from '../components/AppNotices.jsx';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { apiClient } from './apiClient.js';
import { watchOpening, withWakeUp } from './serverWakeUp.js';

const WAKING = 'The server is waking up. After a quiet time this can take a minute.';
const FAILED = 'Cannot reach the server. Trying again…';
const OFFLINE = 'You are offline. The app continues when you are connected.';
const STOPPED = 'The server could not be reached.';
/** 12 retries after 1, 2, 4, and then 8 seconds each. */
const ALL_RETRIES_MS = (1 + 2 + 4 + 9 * 8) * 1_000;

const JSON_TYPE = { 'content-type': 'application/json; charset=utf-8' };

const ok = (config, text = 'Loaded') => ({
  status: 200,
  data: { data: text },
  headers: JSON_TYPE,
  config,
});

/** What the hosting answers while the server is stopped. */
const hostingPage = (config, status) => ({
  status,
  data: '<html></html>',
  headers: { 'content-type': 'text/html' },
  config,
});

const networkError = (config) => new axios.AxiosError('Network Error', 'ERR_NETWORK', config);

const httpError = (config, response) =>
  new axios.AxiosError('Failed', 'ERR_BAD_RESPONSE', config, null, { config, ...response });

const apiError = (config, status) =>
  httpError(config, {
    status,
    data: { error: { code: 'SOME_CODE', message: `Error ${status}` } },
    headers: JSON_TYPE,
  });

const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const after = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

const load = (url, { signal }) => apiClient.get(url, { signal }).then(({ data }) => data.data);

function Data({ url }) {
  const { status, data, error } = useApiQuery(load, url);
  return <p>{status === 'success' ? data : status === 'error' ? error.message : 'Loading'}</p>;
}

/** Open an app that loads `urls` at once. */
const openApp = (...urls) =>
  render(
    <>
      <AppNotices />
      {urls.map((url) => (
        <Data key={url} url={url} />
      ))}
    </>,
  );

const NOTICES = [WAKING, FAILED, OFFLINE, STOPPED];
const visibleNotices = () => NOTICES.filter((text) => screen.queryByText(text));

describe('waiting for the server while the app opens', () => {
  const originalAdapter = apiClient.defaults.adapter;
  let server;
  let online;

  beforeEach(() => {
    vi.useFakeTimers();
    online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    server = vi.fn(async (config) => ok(config));
    apiClient.defaults.adapter = withWakeUp(server);
    watchOpening();
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows nothing when the server is fast', async () => {
    server.mockImplementation((config) => after(3_900, ok(config)));
    const messages = new Set();
    openApp('/a');
    for (let ms = 0; ms < 10_000; ms += 100) {
      await wait(100);
      visibleNotices().forEach((text) => messages.add(text));
    }

    expect(screen.getByText('Loaded')).toBeInTheDocument();
    expect([...messages]).toEqual([]);
  });

  it('says the server is waking up after 4 seconds, until it answers', async () => {
    server.mockImplementation((config) => after(50_000, ok(config)));
    openApp('/a');
    await wait(3_999);
    expect(visibleNotices()).toEqual([]);

    await wait(1);
    expect(visibleNotices()).toEqual([WAKING]);
    expect(screen.getByText(WAKING).closest('[role="status"]')).not.toBeNull();

    await wait(46_000);
    expect(visibleNotices()).toEqual([]);
    expect(screen.getByText('Loaded')).toBeInTheDocument();
    expect(server).toHaveBeenCalledTimes(1);
    expect(server.mock.calls[0][0].timeout).toBeGreaterThan(60_000);
  });

  it.each([
    ['the network fails', (config) => Promise.reject(networkError(config))],
    ['the hosting answers 502', (c) => Promise.reject(httpError(c, hostingPage(c, 502)))],
    ['the server answers 503', (config) => Promise.reject(apiError(config, 503))],
    ['the server answers 504', (config) => Promise.reject(apiError(config, 504))],
    ['the hosting answers with a page', async (config) => hostingPage(config, 200)],
  ])('recovers without a refresh when %s', async (_name, fail) => {
    server.mockImplementationOnce(fail);
    openApp('/a');
    await wait(0);
    expect(visibleNotices()).toEqual([FAILED]);

    await wait(1_000);
    expect(visibleNotices()).toEqual([]);
    expect(screen.getByText('Loaded')).toBeInTheDocument();
    expect(server).toHaveBeenCalledTimes(2);
  });

  it.each([400, 401, 403, 404, 500])('leaves a %i from the API to the page', async (status) => {
    // Not through the session refresh: that is a POST, tested with the API client.
    server.mockImplementation((config) =>
      Promise.reject(config.method === 'get' ? apiError(config, status) : apiError(config, 401)),
    );
    openApp('/a');
    await wait(0);
    expect(visibleNotices()).toEqual([]);
    expect(screen.getByText(`Error ${status}`)).toBeInTheDocument();

    await wait(60_000);
    expect(server.mock.calls.filter(([{ method }]) => method === 'get')).toHaveLength(1);
  });

  it('retries after 1, 2, 4, then 8 seconds, and offers "Try again" after the last', async () => {
    const sentAt = [];
    const start = Date.now();
    server.mockImplementation((config) => {
      sentAt.push((Date.now() - start) / 1_000);
      return Promise.reject(networkError(config));
    });
    openApp('/a');
    await wait(ALL_RETRIES_MS - 1);
    expect(visibleNotices()).toEqual([FAILED]);
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();

    await wait(1);
    expect(sentAt).toEqual([0, 1, 3, 7, 15, 23, 31, 39, 47, 55, 63, 71, 79]);
    expect(visibleNotices()).toEqual([STOPPED]);
    await wait(120_000);
    expect(sentAt).toHaveLength(13);

    // Still asleep: all retries are available again.
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await wait(0);
    expect(visibleNotices()).toEqual([FAILED]);
    await wait(ALL_RETRIES_MS);
    expect(sentAt).toHaveLength(26);

    server.mockImplementation(async (config) => ok(config));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await wait(0);
    expect(visibleNotices()).toEqual([]);
    expect(screen.getByText('Loaded')).toBeInTheDocument();
  });

  it('shows the offline message instead of the others and continues when connected', async () => {
    server.mockImplementation((config) => Promise.reject(networkError(config)));
    openApp('/a');
    await wait(0);
    expect(visibleNotices()).toEqual([FAILED]);

    online.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(visibleNotices()).toEqual([OFFLINE]);
    // Longer than all retries together: being offline doesn't use them up.
    await wait(ALL_RETRIES_MS * 2);
    expect(visibleNotices()).toEqual([OFFLINE]);

    server.mockImplementation(async (config) => ok(config));
    online.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event('online')));
    await wait(0);
    expect(visibleNotices()).toEqual([]);
    expect(screen.getByText('Loaded')).toBeInTheDocument();
  });

  it('keeps one message until every request has its answer', async () => {
    server.mockImplementation((config) =>
      after(config.url === '/a' ? 10_000 : 20_000, ok(config, config.url)),
    );
    openApp('/a', '/b');
    await wait(10_000);
    expect(screen.getByText('/a')).toBeInTheDocument();
    expect(visibleNotices()).toEqual([WAKING]);

    await wait(10_000);
    expect(screen.getByText('/b')).toBeInTheDocument();
    expect(visibleNotices()).toEqual([]);
  });

  it('sends the others again at once when one gets an answer', async () => {
    let awake = false;
    server.mockImplementation((config) => {
      if (config.url === '/slow')
        return after(16_000, ok(config, 'Slow')).finally(() => (awake = true));
      return awake ? Promise.resolve(ok(config)) : Promise.reject(networkError(config));
    });
    openApp('/slow', '/a');
    // The next retry of /a would be at 23 seconds.
    await wait(16_000);
    await wait(0);
    expect(screen.getByText('Loaded')).toBeInTheDocument();
    expect(visibleNotices()).toEqual([]);
  });

  it('forgets requests the app cancels', async () => {
    server.mockImplementation((config) => Promise.reject(networkError(config)));
    const { rerender } = openApp('/a');
    await wait(0);
    expect(visibleNotices()).toEqual([FAILED]);

    rerender(<AppNotices />);
    await wait(0);
    expect(visibleNotices()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    expect(server).toHaveBeenCalledTimes(1);
  });

  it.each(['post', 'put', 'patch', 'delete'])('never repeats a %s', async (method) => {
    server.mockImplementation((config) => Promise.reject(networkError(config)));
    render(<AppNotices />);
    const failed = expect(apiClient[method]('/a')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    await wait(60_000);
    await failed;
    expect(server).toHaveBeenCalledTimes(1);
    expect(visibleNotices()).toEqual([]);
  });

  it('stops watching once the app has opened', async () => {
    openApp('/a');
    await wait(5_000);
    server.mockImplementation((config) => Promise.reject(networkError(config)));

    const failed = expect(apiClient.get('/b')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    await wait(0);
    await failed;
    expect(visibleNotices()).toEqual([]);
  });
});
