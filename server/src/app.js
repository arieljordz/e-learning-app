import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { requestLogger } from './middleware/requestLogger.js';
import { createRateLimiter } from './middleware/rateLimiter.js';
import { clientAddress } from './middleware/clientAddress.js';
import { website } from './middleware/website.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { refuseChangesWhilePaused, sendDataVersion } from './modules/backup/maintenance.js';
import { AppError } from './utils/AppError.js';
import { createApiV1Router } from './routes/index.js';
import { openApiDocument } from './docs/openapi.js';

/** Fits a full-length lesson in multi-byte scripts, or a large quiz. */
const CONTENT_BODY_LIMIT = '1mb';

/**
 * Quizzes save every answer, and a whole class may share one IP address, so
 * attempts get a separate, larger allowance.
 */
const ATTEMPT_RATE_FACTOR = 20;

/**
 * Build the Express application. No side effects (no DB connection, no
 * listening socket), so tests can create isolated instances. With `websiteDir`,
 * a folder with the built client, it also serves the website. Until `isReady()`
 * the API only answers health checks.
 */
export function createApp(config = env, { websiteDir = null, isReady = () => true } = {}) {
  const app = express();

  app.disable('x-powered-by');
  if (config.TRUST_PROXY > 0) app.set('trust proxy', config.TRUST_PROXY);

  app.use(requestLogger);
  // Before the API's security headers and origin check, which don't suit pages.
  if (websiteDir) app.use(website(websiteDir));
  app.use(helmet());
  if (config.CLIENT_IP_HEADER) app.use(clientAddress(config.CLIENT_IP_HEADER));
  // Responses are personal: keep them out of shared caches and the browser's disk.
  app.use('/api/v1', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(
    cors({
      origin(origin, callback) {
        // Same-origin and non-browser requests send no Origin header.
        if (!origin || config.CORS_ORIGINS.includes(origin)) return callback(null, true);
        return callback(
          new AppError('Origin not allowed.', { statusCode: 403, code: 'CORS_REJECTED' }),
        );
      },
      credentials: true,
      exposedHeaders: ['X-Data-Version'],
    }),
  );
  // Lessons, quizzes, essays, and their grades are much larger than any other
  // payload. The first parser to run wins, so every other route keeps the tighter limit.
  app.use(
    [
      '/api/v1/lessons',
      '/api/v1/quizzes',
      '/api/v1/question-banks',
      '/api/v1/attempts',
      '/api/v1/teacher/results',
    ],
    express.json({ limit: CONTENT_BODY_LIMIT }),
  );
  app.use(express.json({ limit: config.JSON_BODY_LIMIT }));
  app.use(cookieParser());

  app.use(
    '/api/v1/attempts',
    createRateLimiter({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      limit: config.RATE_LIMIT_MAX * ATTEMPT_RATE_FACTOR,
    }),
  );
  app.use(
    '/api/v1',
    createRateLimiter({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      limit: config.RATE_LIMIT_MAX,
      skip: (req) => /^\/attempts(\/|$)/i.test(req.path),
    }),
  );
  app.get('/api/v1/openapi.json', (req, res) => res.json(openApiDocument));
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));
  app.use('/api/v1', (req, res, next) => {
    if (isReady() || /^\/health(\/|$)/i.test(req.path)) return next();
    throw new AppError('The server is starting. Try again in a minute.', {
      statusCode: 503,
      code: 'STARTING',
    });
  });
  app.use('/api/v1', sendDataVersion, refuseChangesWhilePaused);
  app.use('/api/v1', createApiV1Router(config));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
