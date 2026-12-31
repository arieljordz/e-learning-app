import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addBuildToServiceWorker } from '../../serviceWorkerBuild.js';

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
  const ORIGIN = 'https://app.test';
  const FILES = ['/assets/index-abc.js', '/icons/icon.svg', '/index.html', '/offline.html'];
  let handlers;
  let fetchMock;
  let cache;
  let caches;
  let self;

  beforeEach(() => {
    handlers = {};
    fetchMock = vi.fn();
    cache = { match: vi.fn(async (file) => `stored ${file}`), addAll: vi.fn(async () => {}) };
    caches = { open: vi.fn(async () => cache), keys: vi.fn(), delete: vi.fn(async () => true) };
    self = {
      BUILD: { version: 'v2', files: FILES },
      location: { origin: ORIGIN },
      clients: { claim: vi.fn() },
      skipWaiting: vi.fn(),
      addEventListener: (type, handler) => (handlers[type] = handler),
    };
    class Request {
      constructor(url, options) {
        Object.assign(this, { url, ...options });
      }
    }
    new Function('self', 'caches', 'fetch', 'Request', readPublic('sw.js').toString())(
      self,
      caches,
      fetchMock,
      Request,
    );
  });

  /** Resolves to the worker's response, or undefined when it leaves the request alone. */
  function request(path, mode = 'cors', method = 'GET') {
    const url = new URL(path, ORIGIN).href;
    const event = { request: { url, mode, method }, respondWith: vi.fn() };
    handlers.fetch(event);
    return event.respondWith.mock.calls[0]?.[0];
  }

  /** Run a lifecycle event until the worker is done with it. */
  async function run(type) {
    const event = { waitUntil: vi.fn() };
    handlers[type](event);
    await event.waitUntil.mock.calls[0][0];
  }

  it.each([
    ['API requests', '/api/v1/attempts/1'],
    ['API pages', '/api/v1/docs/', 'navigate'],
    ['requests that change data', '/index.html', 'cors', 'POST'],
    ['other sites', 'https://res.cloudinary.com/index.html'],
    ['files outside the build', '/assets/index-old.js'],
  ])('never handles %s', (_name, path, mode, method) => {
    expect(request(path, mode, method)).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens every page from the device, without the server', async () => {
    await expect(request('/', 'navigate')).resolves.toBe('stored /index.html');
    await expect(request('/student/lessons/1?q=a', 'navigate')).resolves.toBe('stored /index.html');
    await expect(request('/assets/index-abc.js')).resolves.toBe('stored /assets/index-abc.js');
    expect(caches.open).toHaveBeenCalledWith('learnhub-app-v2');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the server, then the offline page, when the stored page is gone', async () => {
    cache.match.mockImplementation(async (file) =>
      file === '/offline.html' ? 'offline' : undefined,
    );
    fetchMock.mockResolvedValueOnce('from server');
    await expect(request('/student', 'navigate')).resolves.toBe('from server');
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(request('/student', 'navigate')).resolves.toBe('offline');
  });

  it('stores the build, then waits for the visitor to switch', async () => {
    await run('install');
    const stored = cache.addAll.mock.calls[0][0].map((item) => item.url ?? item);
    expect(stored).toEqual(FILES);
    expect(self.skipWaiting).not.toHaveBeenCalled();

    handlers.message({ data: 'use-new-version' });
    expect(self.skipWaiting).toHaveBeenCalled();
  });

  it("deletes only this app's old caches", async () => {
    caches.keys.mockResolvedValue(['learnhub-app-v1', 'learnhub-app-v2', 'offline-v1', 'other']);
    await run('activate');
    expect(caches.delete.mock.calls.flat()).toEqual(['learnhub-app-v1', 'offline-v1']);
  });
});

describe('service worker build', () => {
  let dir;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'sw-build-'));
    mkdirSync(path.join(dir, 'assets'));
    writeFileSync(path.join(dir, 'assets', 'index-abc.js'), 'app');
    writeFileSync(path.join(dir, 'index.html'), 'page');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function build() {
    writeFileSync(path.join(dir, 'sw.js'), '// worker');
    addBuildToServiceWorker(dir);
    const self = {};
    new Function('self', readFileSync(path.join(dir, 'sw.js'), 'utf8'))(self);
    return self.BUILD;
  }

  it('lists the built files under a version that follows their content', () => {
    const first = build();
    expect(first.files).toEqual(['/assets/index-abc.js', '/index.html']);
    expect(build().version).toBe(first.version);

    writeFileSync(path.join(dir, 'index.html'), 'changed page');
    expect(build().version).not.toBe(first.version);
  });
});

describe('new version message', () => {
  let registration;
  let container;
  let update;

  /** Load the page with a worker in the given state. */
  async function openPage({ active = null, waiting = null } = {}) {
    registration = Object.assign(new EventTarget(), { active, waiting, installing: null });
    container = Object.assign(new EventTarget(), { register: vi.fn(async () => registration) });
    vi.stubGlobal('navigator', { serviceWorker: container });
    vi.resetModules();
    update = await import('./registerServiceWorker.js');
    update.registerServiceWorker();
    window.dispatchEvent(new Event('load'));
    await vi.waitFor(() => expect(container.register).toHaveBeenCalledWith('/sw.js'));
    await Promise.resolve();
  }

  /** A worker is downloaded and installed while the page is open. */
  function install() {
    const worker = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() });
    registration.installing = worker;
    registration.dispatchEvent(new Event('updatefound'));
    Object.assign(registration, { installing: null, waiting: worker });
    worker.state = 'installed';
    worker.dispatchEvent(new Event('statechange'));
    return worker;
  }

  afterEach(() => vi.unstubAllGlobals());

  it('stays away on the first install', async () => {
    await openPage();
    install();
    expect(update.isUpdateReady()).toBe(false);
  });

  it('shows when a newer version was stored earlier', async () => {
    await openPage({ active: {}, waiting: {} });
    expect(update.isUpdateReady()).toBe(true);
  });

  it('shows when a newer version arrives, and switches only on Reload', async () => {
    await openPage({ active: {} });
    const onChange = vi.fn();
    update.subscribeToUpdate(onChange);
    expect(update.isUpdateReady()).toBe(false);

    const worker = install();
    expect(update.isUpdateReady()).toBe(true);
    expect(onChange).toHaveBeenCalled();
    expect(worker.postMessage).not.toHaveBeenCalled();

    update.applyUpdate();
    expect(worker.postMessage).toHaveBeenCalledWith('use-new-version');
  });
});
