import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const readPublic = (name) => readFileSync(`public/${name}`);

describe('manifest', () => {
  const manifest = JSON.parse(readPublic('manifest.webmanifest'));

  it('has what browsers require to offer installation', () => {
    expect(manifest).toMatchObject({ name: 'LearnHub', start_url: '/', display: 'standalone' });
    const sizes = manifest.icons.filter((i) => i.purpose === 'any').map((i) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  });

  it.each(manifest.icons)('$src is a PNG of the declared size', ({ src, sizes }) => {
    const png = readPublic(src.slice(1));
    expect(png.toString('latin1', 1, 4)).toBe('PNG');
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
  });
});

describe('service worker', () => {
  const offlinePage = { name: 'offline page' };
  let handlers;
  let fetchMock;
  let caches;

  beforeEach(() => {
    handlers = {};
    fetchMock = vi.fn();
    caches = { match: vi.fn(async () => offlinePage) };
    const self = { addEventListener: (type, handler) => (handlers[type] = handler) };
    new Function('self', 'caches', 'fetch', readPublic('sw.js').toString())(
      self,
      caches,
      fetchMock,
    );
  });

  afterEach(() => vi.restoreAllMocks());

  /** Resolves to the worker's response, or undefined when it leaves the request alone. */
  function request(path, mode) {
    const event = { request: { url: `https://app.test${path}`, mode }, respondWith: vi.fn() };
    handlers.fetch(event);
    return event.respondWith.mock.calls[0]?.[0];
  }

  it('never handles API requests or files', () => {
    expect(request('/api/v1/attempts/1', 'cors')).toBeUndefined();
    expect(request('/api/v1/docs/', 'navigate')).toBeUndefined();
    expect(request('/assets/index.js', 'no-cors')).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads pages from the network', async () => {
    const page = { name: 'page' };
    fetchMock.mockResolvedValueOnce(page);
    await expect(request('/student', 'navigate')).resolves.toBe(page);
    expect(caches.match).not.toHaveBeenCalled();
  });

  it('shows the offline page when a page cannot be loaded', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(request('/student', 'navigate')).resolves.toBe(offlinePage);
  });
});
