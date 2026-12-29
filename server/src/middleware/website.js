import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Router } from 'express';
import helmet from 'helmet';

const BUILD_DIR = fileURLToPath(new URL('../../../client/dist', import.meta.url));

/** Every other site the pages may use: Cloudinary for lesson images, YouTube for videos. */
const contentSecurityPolicy = {
  useDefaults: false,
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:', 'https://res.cloudinary.com'],
    connectSrc: ["'self'", 'https://api.cloudinary.com'],
    frameSrc: ['https://www.youtube-nocookie.com'],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  },
};

/**
 * The folder with the built website, or null to run as an API only: outside
 * production, where Vite serves the website, and when there is no build.
 */
export function findWebsiteBuild(config, dir = BUILD_DIR) {
  if (config.NODE_ENV !== 'production') return null;
  return existsSync(path.join(dir, 'index.html')) ? dir : null;
}

function decodedPath(req) {
  try {
    return decodeURIComponent(req.path);
  } catch {
    return null;
  }
}

/** Page addresses never contain a dot, so anything with one is a missing file. */
const isPage = (pathname) => !pathname.includes('.') && !/^\/assets(\/|$)/i.test(pathname);

/**
 * Serve the built website from `dir`. API requests pass through untouched, and
 * missing files continue to the 404 handler instead of getting the app page.
 */
export function website(dir) {
  const router = Router();

  router.use((req, res, next) => {
    const pathname = decodedPath(req);
    // A malformed address is never a page or a file.
    const skip = pathname === null || /^\/api(\/|$)/i.test(pathname);
    next(skip ? 'router' : undefined);
  });
  router.use(
    helmet({
      contentSecurityPolicy,
      // YouTube's player refuses to play without a referrer.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      xFrameOptions: { action: 'deny' },
    }),
  );

  // Vite puts a content hash in these names, so a changed file has a new address.
  router.use(
    '/assets',
    express.static(path.join(dir, 'assets'), {
      index: false,
      redirect: false,
      immutable: true,
      maxAge: '1y',
    }),
  );
  // Everything else keeps its name between releases: always recheck it.
  const recheck = (res) => res.set('Cache-Control', 'no-cache');
  router.use(
    express.static(dir, {
      index: false,
      redirect: false,
      cacheControl: false,
      setHeaders: recheck,
    }),
  );
  router.get('/{*page}', (req, res, next) => {
    if (!isPage(decodedPath(req))) return next();
    recheck(res);
    return res.sendFile('index.html', { root: dir, cacheControl: false });
  });

  router.use((req, res, next) => {
    // A file missing during a release must not stay missing in a cache.
    res.set('Cache-Control', 'no-store');
    next();
  });

  return router;
}
