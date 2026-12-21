/**
 * OpenAPI 3.1 document for /api/v1. Keep in sync with implemented routes.
 */
const errorEnvelope = {
  type: 'object',
  required: ['success', 'error'],
  properties: {
    success: { type: 'boolean', const: false },
    error: {
      type: 'object',
      required: ['code', 'message', 'details'],
      properties: {
        code: { type: 'string', example: 'VALIDATION_ERROR' },
        message: { type: 'string' },
        details: { type: 'array', items: {} },
      },
    },
  },
};

const healthReport = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['ok', 'degraded'] },
    timestamp: { type: 'string', format: 'date-time' },
    uptimeSeconds: { type: 'integer' },
    version: { type: 'string' },
    database: {
      type: 'object',
      properties: {
        state: {
          type: 'string',
          enum: ['disconnected', 'connected', 'connecting', 'disconnecting'],
        },
        reachable: { type: 'boolean' },
      },
    },
  },
};

const healthEnvelope = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: { $ref: '#/components/schemas/HealthReport' },
    message: { type: 'string' },
  },
};

const errorResponse = (description) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
});

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'E-Learning Platform API',
    version: '0.1.0',
    description:
      'REST API for the MERN e-learning platform. Responses use a shared envelope: ' +
      '`{ success, data, message }` on success and `{ success: false, error }` on failure.',
  },
  servers: [{ url: '/api/v1' }],
  tags: [{ name: 'System', description: 'Operational endpoints' }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Readiness check (API + database)',
        responses: {
          200: {
            description: 'API and database are healthy.',
            content: { 'application/json': { schema: healthEnvelope } },
          },
          503: {
            description: 'API is running but the database is unreachable (`success: false`).',
            content: { 'application/json': { schema: healthEnvelope } },
          },
          429: { $ref: '#/components/responses/TooManyRequests' },
        },
      },
    },
    '/health/live': {
      get: {
        tags: ['System'],
        summary: 'Liveness check (process is up; no dependency checks)',
        responses: { 200: { description: 'Process is alive.' } },
      },
    },
  },
  components: {
    schemas: { ErrorEnvelope: errorEnvelope, HealthReport: healthReport },
    responses: {
      NotFound: errorResponse('Route or resource not found.'),
      TooManyRequests: errorResponse('Rate limit exceeded.'),
    },
  },
};
