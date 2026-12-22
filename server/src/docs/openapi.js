/**
 * OpenAPI 3.1 document for /api/v1. Keep in sync with implemented routes.
 */

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema) => ({ 'application/json': { schema } });

/** Success envelope wrapping `dataSchema`. */
const envelope = (dataSchema) => ({
  type: 'object',
  required: ['success', 'data', 'message'],
  properties: {
    success: { type: 'boolean', const: true },
    data: dataSchema,
    message: { type: 'string' },
  },
});

const ok = (description, dataSchema = { type: 'null' }) => ({
  description,
  content: json(envelope(dataSchema)),
});

const userData = { type: 'object', properties: { user: ref('User') } };

const errors = (...codes) =>
  Object.fromEntries(codes.map((code) => [code, { $ref: `#/components/responses/E${code}` }]));

const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', pattern: '^[a-f\\d]{24}$' },
};

const pageParams = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  {
    name: 'limit',
    in: 'query',
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
  },
];

const password = {
  type: 'string',
  minLength: 8,
  description: 'At least 8 characters, at most 72 bytes.',
};
const name = { type: 'string', minLength: 1, maxLength: 60 };
const role = { type: 'string', enum: ['admin', 'teacher', 'student'] };

const healthEnvelope = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    data: ref('HealthReport'),
    message: { type: 'string' },
  },
};

const cookieAuth = [{ cookieAuth: [] }];

const objectId = { type: 'string', pattern: '^[a-f\\d]{24}$' };
const search = { name: 'q', in: 'query', schema: { type: 'string', maxLength: 100 } };
const lessonType = { type: 'string', enum: ['lesson', 'story', 'topic'] };
const lessonStatus = { type: 'string', enum: ['draft', 'published', 'archived'] };

const subjectData = { type: 'object', properties: { subject: ref('Subject') } };
const lessonData = { type: 'object', properties: { lesson: ref('Lesson') } };

const classData = { type: 'object', properties: { class: ref('Class') } };
const classFields = {
  name: { type: 'string', minLength: 1, maxLength: 80 },
  section: { type: 'string', maxLength: 40 },
  hasLeaderboard: {
    type: 'boolean',
    default: false,
    description: 'Lets students who choose to be shown compare points.',
  },
};

const subjectFields = {
  name: { type: 'string', minLength: 1, maxLength: 80 },
  description: { type: 'string', maxLength: 500 },
};
const lessonFields = {
  title: { type: 'string', minLength: 1, maxLength: 150 },
  description: { type: 'string', maxLength: 500 },
  content: {
    type: 'string',
    maxLength: 200000,
    description: 'HTML. Sanitized on the server; the response shows what was stored.',
  },
  type: lessonType,
  category: { type: 'string', maxLength: 60 },
  subjectId: objectId,
  classIds: {
    type: 'array',
    maxItems: 50,
    items: objectId,
    default: [],
    description:
      "Only students in these classes see the lesson and its quizzes; empty means every student. Must be active classes of the lesson's teacher.",
  },
};

const quizData = { type: 'object', properties: { quiz: ref('Quiz') } };
const quizFields = {
  title: { type: 'string', minLength: 1, maxLength: 150 },
  instructions: { type: 'string', maxLength: 2000 },
  durationSeconds: { type: 'integer', minimum: 30, maximum: 14400 },
  passingScorePercent: { type: 'integer', minimum: 0, maximum: 100, default: 60 },
  maxAttempts: { type: 'integer', minimum: 1, maximum: 20, default: 1 },
  showAnswersAfterSubmit: { type: 'boolean', default: false },
  shuffleQuestions: {
    type: 'boolean',
    default: false,
    description: 'Each new attempt gets its own question order.',
  },
  shuffleOptions: {
    type: 'boolean',
    default: false,
    description: 'Each new attempt gets its own order of multiple-choice options.',
  },
  awardsCertificate: {
    type: 'boolean',
    default: false,
    description: 'Passing gives a certificate. Applies to attempts started afterwards.',
  },
  questionsPerAttempt: {
    type: ['integer', 'null'],
    minimum: 1,
    maximum: 100,
    default: null,
    description:
      'Ask this many random questions in each attempt; null asks all. Needs that many questions, all with the same points.',
  },
  questions: {
    type: 'array',
    maxItems: 100,
    items: ref('QuestionInput'),
    description: 'The whole ordered list. Include the id of a question to keep it.',
  },
};
const attemptLimitData = {
  type: 'object',
  properties: {
    attemptLimit: {
      type: 'object',
      properties: {
        maxAttempts: { type: 'integer' },
        extraAttempts: { type: 'integer' },
        used: { type: 'integer' },
        left: { type: 'integer' },
      },
    },
  },
};
const questionBankData = { type: 'object', properties: { questionBank: ref('QuestionBank') } };
const questionBankFields = {
  title: { type: 'string', minLength: 1, maxLength: 150 },
  description: { type: 'string', maxLength: 500 },
  questions: {
    type: 'array',
    maxItems: 300,
    items: ref('QuestionInput'),
    description: 'The whole ordered list. Include the id of a question to keep it.',
  },
};
const scoreSummary = {
  takenCount: { type: 'integer' },
  passedCount: { type: 'integer' },
  averagePercentage: { type: ['number', 'null'] },
};
const unreadData = { type: 'object', properties: { unreadCount: { type: 'integer' } } };
const attemptData = { type: 'object', properties: { attempt: ref('Attempt') } };
const questionType = {
  type: 'string',
  enum: ['multiple_choice', 'true_false', 'fill_blank', 'essay'],
};
const attemptStatus = { type: 'string', enum: ['in_progress', 'submitted', 'expired'] };
const quizListQuery = [
  ...pageParams,
  search,
  { name: 'status', in: 'query', schema: lessonStatus },
];

const body = (properties, required) => ({
  required: true,
  content: json({
    type: 'object',
    additionalProperties: false,
    ...(required ? { required } : { minProperties: 1 }),
    properties,
  }),
});

/** An operation on /{id} without a request body, such as publish or archive. */
const action = (tag, summary, description, data, ...codes) => ({
  tags: [tag],
  summary,
  description,
  security: cookieAuth,
  responses: { 200: ok('The updated resource.', data), ...errors(400, 401, 403, 404, ...codes) },
});

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'E-Learning Platform API',
    version: '1.0.0',
    description: [
      'REST API for the MERN e-learning platform.',
      '',
      'Responses use a shared envelope: `{ success, data, message }` on success and',
      '`{ success: false, error: { code, message, details } }` on failure.',
      '',
      '**Authentication:** `POST /auth/login` sets two HTTP-only, SameSite=Lax cookies:',
      '`access_token` (JWT, 15 min, path `/`) and `refresh_token` (opaque, 7 days, path',
      '`/api/v1/auth`). Tokens are never returned in response bodies. When a request fails',
      'with 401, call `POST /auth/refresh` once and retry. A `REFRESH_SUPERSEDED` code',
      'means another request already refreshed: retry without refreshing again.',
    ].join('\n'),
  },
  servers: [{ url: '/api/v1' }],
  tags: [
    { name: 'System', description: 'Operational endpoints' },
    { name: 'Auth', description: 'Sign-in, session refresh, sign-out' },
    { name: 'Users', description: 'Profiles and admin account management' },
    { name: 'Classes', description: 'Classes and the students enrolled in them' },
    { name: 'Subjects', description: 'Shared subject catalog' },
    { name: 'Lessons', description: 'Lesson authoring, publishing, and reading' },
    { name: 'Media', description: 'Uploading images for lessons' },
    { name: 'Quizzes', description: 'Quiz settings, questions, and publishing' },
    { name: 'Attempts', description: "A student's own quiz attempts" },
    { name: 'Achievements', description: 'Points, badges, and class leaderboards' },
    { name: 'Question banks', description: 'Reusable questions of a teacher' },
    { name: 'Certificates', description: 'Certificates earned by passing a quiz' },
    { name: 'Notifications', description: "A user's own notifications" },
    { name: 'Reports', description: 'Results for teachers and admins' },
    { name: 'Audit', description: 'Security activity log (admin)' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Readiness check (API + database)',
        responses: {
          200: { description: 'API and database are healthy.', content: json(healthEnvelope) },
          503: {
            description: 'API is running but the database is unreachable (`success: false`).',
            content: json(healthEnvelope),
          },
          ...errors(429),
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

    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with email and password',
        description:
          'Unknown email and wrong password return the same 401. Inactive accounts get 403 ' +
          '(only after a correct password). Failed attempts are rate-limited per account and IP.',
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            additionalProperties: false,
            required: ['email', 'password'],
            properties: {
              email: { type: 'string', format: 'email' },
              password: { type: 'string' },
            },
          }),
        },
        responses: {
          200: ok('Signed in; auth cookies set.', userData),
          ...errors(400, 401, 403, 429),
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate the refresh token and issue a new access token',
        description:
          'Uses the `refresh_token` cookie. Reusing an already-rotated token (outside a 30s ' +
          'grace window) signs the user out of every session.',
        responses: {
          200: ok('New auth cookies set.', userData),
          ...errors(401, 403),
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Sign out (revokes this session and clears cookies)',
        responses: { 200: ok('Signed out.') },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Current user',
        security: cookieAuth,
        responses: { 200: ok('The signed-in user.', userData), ...errors(401, 403) },
      },
    },

    '/users/me': {
      patch: {
        tags: ['Users'],
        summary: 'Update own profile (names and leaderboard choice)',
        description: 'Any other field (role, email, isActive, ...) is rejected with 400.',
        security: cookieAuth,
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            additionalProperties: false,
            minProperties: 1,
            properties: {
              firstName: name,
              lastName: name,
              showOnLeaderboards: {
                type: 'boolean',
                description: 'Students: show my name and points to classmates.',
              },
            },
          }),
        },
        responses: { 200: ok('Profile updated.', userData), ...errors(400, 401) },
      },
    },
    '/users/me/password': {
      patch: {
        tags: ['Users'],
        summary: 'Change own password',
        description:
          'Signs out every other session and sets fresh cookies for this one. A wrong ' +
          'current password returns 400 `INVALID_CURRENT_PASSWORD`.',
        security: cookieAuth,
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            additionalProperties: false,
            required: ['currentPassword', 'newPassword'],
            properties: { currentPassword: { type: 'string' }, newPassword: password },
          }),
        },
        responses: { 200: ok('Password changed.', userData), ...errors(400, 401) },
      },
    },
    '/users': {
      get: {
        tags: ['Users'],
        summary: 'List users (admin)',
        security: cookieAuth,
        parameters: [
          ...pageParams,
          {
            name: 'q',
            in: 'query',
            description: 'Search name or email',
            schema: { type: 'string', maxLength: 100 },
          },
          { name: 'role', in: 'query', schema: role },
          { name: 'isActive', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          {
            name: 'sort',
            in: 'query',
            schema: {
              type: 'string',
              enum: [
                'createdAt',
                '-createdAt',
                'lastName',
                '-lastName',
                'email',
                '-email',
                'lastLoginAt',
                '-lastLoginAt',
              ],
              default: '-createdAt',
            },
          },
        ],
        responses: { 200: ok('A page of users.', ref('UserPage')), ...errors(400, 401, 403) },
      },
      post: {
        tags: ['Users'],
        summary: 'Create a user with a temporary password (admin)',
        description: 'The new user must change the password at first sign-in.',
        security: cookieAuth,
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            additionalProperties: false,
            required: ['firstName', 'lastName', 'email', 'role', 'password'],
            properties: {
              firstName: name,
              lastName: name,
              email: { type: 'string', format: 'email' },
              role,
              password,
            },
          }),
        },
        responses: { 201: ok('User created.', userData), ...errors(400, 401, 403, 409) },
      },
    },
    '/users/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Users'],
        summary: 'Get a user (admin, or yourself)',
        description: 'Non-admins get 404 for anyone but themselves.',
        security: cookieAuth,
        responses: { 200: ok('The user.', userData), ...errors(400, 401, 404) },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update a user (admin: names, email, role; self: names only)',
        description: 'Admins cannot change their own role (409 `CANNOT_MODIFY_SELF`).',
        security: cookieAuth,
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            additionalProperties: false,
            minProperties: 1,
            properties: {
              firstName: name,
              lastName: name,
              email: { type: 'string', format: 'email' },
              role,
            },
          }),
        },
        responses: { 200: ok('User updated.', userData), ...errors(400, 401, 404, 409) },
      },
    },
    '/users/{id}/status': {
      parameters: [idParam],
      patch: {
        tags: ['Users'],
        summary: 'Activate or deactivate a user (admin)',
        description:
          'Deactivation signs the user out everywhere. Admins cannot deactivate themselves.',
        security: cookieAuth,
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            additionalProperties: false,
            required: ['isActive'],
            properties: { isActive: { type: 'boolean' } },
          }),
        },
        responses: { 200: ok('Status updated.', userData), ...errors(400, 401, 403, 404, 409) },
      },
    },
    '/users/{id}/password': {
      parameters: [idParam],
      patch: {
        tags: ['Users'],
        summary: 'Set a temporary password for a user (admin)',
        description: 'Signs the user out everywhere and forces a password change at next sign-in.',
        security: cookieAuth,
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            additionalProperties: false,
            required: ['password'],
            properties: { password },
          }),
        },
        responses: {
          200: ok('Temporary password set.', userData),
          ...errors(400, 401, 403, 404, 409),
        },
      },
    },

    '/classes': {
      get: {
        tags: ['Classes'],
        summary: 'List classes by name',
        description:
          'Teachers get their own classes, admins all, and students the active classes they are in, whatever `status` says.',
        security: cookieAuth,
        parameters: [
          ...pageParams,
          search,
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['active', 'archived'], default: 'active' },
          },
          { name: 'teacherId', in: 'query', schema: objectId },
        ],
        responses: { 200: ok('A page of classes.', ref('ClassPage')), ...errors(400, 401) },
      },
      post: {
        tags: ['Classes'],
        summary: 'Create a class (teacher)',
        description:
          'The class belongs to the signed-in teacher. Fails with 409 `CLASS_NAME_TAKEN` if they have an active class with this name and section.',
        security: cookieAuth,
        requestBody: body(classFields, ['name']),
        responses: { 201: ok('Class created.', classData), ...errors(400, 401, 403, 409) },
      },
    },
    '/classes/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Classes'],
        summary: 'Get a class',
        description: 'Staff also get the enrolled students. Students never see their classmates.',
        security: cookieAuth,
        responses: { 200: ok('The class.', classData), ...errors(400, 401, 404) },
      },
      patch: {
        tags: ['Classes'],
        summary: 'Update a class (owner, admin)',
        security: cookieAuth,
        requestBody: body(classFields),
        responses: { 200: ok('Class updated.', classData), ...errors(400, 401, 403, 404, 409) },
      },
      delete: action(
        'Classes',
        'Archive a class (owner, admin)',
        'Soft delete. Students stay enrolled but no longer see the class, and it can only be changed after restoring it.',
        classData,
      ),
    },
    '/classes/{id}/restore': {
      parameters: [idParam],
      post: action(
        'Classes',
        'Restore an archived class (owner, admin)',
        'Fails with 409 `CLASS_NAME_TAKEN` if an active class now uses the name and section.',
        classData,
        409,
      ),
    },
    '/classes/{id}/candidates': {
      parameters: [idParam],
      get: {
        tags: ['Classes'],
        summary: 'List active students who are not in the class (owner, admin)',
        description:
          'Every word of `q` must be in the name. A complete email address also finds its owner. Only names are returned.',
        security: cookieAuth,
        parameters: [...pageParams, search],
        responses: {
          200: ok('A page of students.', {
            type: 'object',
            properties: {
              items: { type: 'array', items: ref('PersonRef') },
              pagination: ref('Pagination'),
            },
          }),
          ...errors(400, 401, 403, 404),
        },
      },
    },
    '/classes/{id}/students': {
      parameters: [idParam],
      post: {
        tags: ['Classes'],
        summary: 'Enroll students (owner, admin)',
        description:
          'All must be active students, or none is added. Repeating is harmless. Fails with 409 `CLASS_FULL` above 200 students, or `CLASS_ARCHIVED`.',
        security: cookieAuth,
        requestBody: body(
          { studentIds: { type: 'array', minItems: 1, maxItems: 100, items: objectId } },
          ['studentIds'],
        ),
        responses: { 200: ok('Students added.', classData), ...errors(400, 401, 403, 404, 409) },
      },
    },
    '/classes/{id}/students/{studentId}': {
      parameters: [idParam, { ...idParam, name: 'studentId' }],
      delete: action(
        'Classes',
        'Remove a student from a class (owner, admin)',
        "The student's results are kept. Fails with 409 `CLASS_ARCHIVED` for an archived class.",
        classData,
        409,
      ),
    },

    '/subjects': {
      get: {
        tags: ['Subjects'],
        summary: 'List subjects by name',
        description: 'Students always get active subjects, whatever `status` says.',
        security: cookieAuth,
        parameters: [
          ...pageParams,
          search,
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['active', 'archived'], default: 'active' },
          },
        ],
        responses: { 200: ok('A page of subjects.', ref('SubjectPage')), ...errors(400, 401) },
      },
      post: {
        tags: ['Subjects'],
        summary: 'Create a subject (teacher, admin)',
        security: cookieAuth,
        requestBody: body(subjectFields, ['name']),
        responses: { 201: ok('Subject created.', subjectData), ...errors(400, 401, 403, 409) },
      },
    },
    '/subjects/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Subjects'],
        summary: 'Get a subject',
        security: cookieAuth,
        responses: { 200: ok('The subject.', subjectData), ...errors(400, 401, 404) },
      },
      patch: {
        tags: ['Subjects'],
        summary: 'Update a subject (creator, admin)',
        security: cookieAuth,
        requestBody: body(subjectFields),
        responses: { 200: ok('Subject updated.', subjectData), ...errors(400, 401, 403, 404, 409) },
      },
      delete: action(
        'Subjects',
        'Archive a subject (creator, admin)',
        'Soft delete. Existing lessons keep their status, but no lesson can be added or published here.',
        subjectData,
      ),
    },
    '/subjects/{id}/restore': {
      parameters: [idParam],
      post: action(
        'Subjects',
        'Restore an archived subject (creator, admin)',
        'Fails with 409 `SUBJECT_NAME_TAKEN` if an active subject now uses the name.',
        subjectData,
        409,
      ),
    },

    '/media/image-uploads': {
      post: {
        tags: ['Media'],
        summary: 'Get permission to upload one lesson image (teacher, admin)',
        description:
          'Send the image to `url` as multipart form data with every entry of `fields` and the ' +
          'image as `file`, within an hour. Cloudinary answers with `secure_url`. Returns 409 ' +
          '`UPLOADS_NOT_CONFIGURED` when the server has no Cloudinary account.',
        security: cookieAuth,
        responses: {
          201: ok('The signed upload.', {
            type: 'object',
            properties: {
              upload: {
                type: 'object',
                properties: {
                  url: { type: 'string', format: 'uri' },
                  fields: { type: 'object', additionalProperties: { type: 'string' } },
                },
              },
            },
          }),
          ...errors(401, 403, 409),
        },
      },
    },
    '/lessons': {
      get: {
        tags: ['Lessons'],
        summary: 'List lessons (without content)',
        description:
          'Students see published lessons, teachers their own, admins all. Filters only narrow ' +
          'that scope. Archived lessons are listed only with `status=archived`.',
        security: cookieAuth,
        parameters: [
          ...pageParams,
          search,
          { name: 'subjectId', in: 'query', schema: objectId },
          { name: 'teacherId', in: 'query', schema: objectId },
          { name: 'type', in: 'query', schema: lessonType },
          { name: 'status', in: 'query', schema: lessonStatus },
          {
            name: 'sort',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['updatedAt', '-updatedAt', 'publishedAt', '-publishedAt', 'title', '-title'],
              default: '-updatedAt',
            },
          },
        ],
        responses: { 200: ok('A page of lessons.', ref('LessonPage')), ...errors(400, 401) },
      },
      post: {
        tags: ['Lessons'],
        summary: 'Create a draft lesson (teacher, admin)',
        description: 'The requester becomes the owner. The subject must be active.',
        security: cookieAuth,
        requestBody: body(lessonFields, ['title', 'subjectId']),
        responses: { 201: ok('Lesson created.', lessonData), ...errors(400, 401, 403) },
      },
    },
    '/lessons/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Lessons'],
        summary: 'Get a lesson with its content',
        description: 'Lessons outside your scope return 404.',
        security: cookieAuth,
        responses: { 200: ok('The lesson.', lessonData), ...errors(400, 401, 404) },
      },
      patch: {
        tags: ['Lessons'],
        summary: 'Update a lesson (owner, admin)',
        description: 'Changes to a published lesson are visible at once. It cannot be emptied.',
        security: cookieAuth,
        requestBody: body(lessonFields),
        responses: { 200: ok('Lesson updated.', lessonData), ...errors(400, 401, 403, 404, 409) },
      },
      delete: action('Lessons', 'Archive a lesson (owner, admin)', 'Soft delete.', lessonData, 409),
    },
    '/lessons/{id}/publish': {
      parameters: [idParam],
      post: action(
        'Lessons',
        'Publish a draft (owner, admin)',
        'Needs readable content and an active subject.',
        lessonData,
        409,
      ),
    },
    '/lessons/{id}/unpublish': {
      parameters: [idParam],
      post: action(
        'Lessons',
        'Return a published lesson to draft (owner, admin)',
        'Students lose access immediately.',
        lessonData,
        409,
      ),
    },
    '/lessons/{id}/restore': {
      parameters: [idParam],
      post: action(
        'Lessons',
        'Restore an archived lesson as a draft (owner, admin)',
        'It must be published again before students can see it.',
        lessonData,
        409,
      ),
    },

    '/lessons/{lessonId}/quizzes': {
      parameters: [{ name: 'lessonId', in: 'path', required: true, schema: objectId }],
      get: {
        tags: ['Quizzes'],
        summary: 'List the quizzes of a lesson',
        description:
          'Students get published quizzes as `StudentQuiz`; staff get `QuizSummary`. ' +
          'A lesson outside your scope returns 404.',
        security: cookieAuth,
        parameters: quizListQuery,
        responses: { 200: ok('A page of quizzes.', ref('QuizPage')), ...errors(400, 401, 404) },
      },
      post: {
        tags: ['Quizzes'],
        summary: 'Create a draft quiz (lesson owner, admin)',
        description: "The quiz belongs to the lesson's teacher.",
        security: cookieAuth,
        requestBody: body(quizFields, ['title', 'durationSeconds']),
        responses: { 201: ok('Quiz created.', quizData), ...errors(400, 401, 403, 404, 409) },
      },
    },
    '/quizzes': {
      get: {
        tags: ['Quizzes'],
        summary: 'List quizzes without questions (teacher: own, admin: all)',
        security: cookieAuth,
        parameters: quizListQuery,
        responses: { 200: ok('A page of quizzes.', ref('QuizPage')), ...errors(400, 401, 403) },
      },
    },
    '/quizzes/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Quizzes'],
        summary: 'Get a quiz',
        description:
          'Staff get `Quiz` with the answer key. Students get `StudentQuiz`, without questions, ' +
          'and only while both the quiz and its lesson are published.',
        security: cookieAuth,
        responses: {
          200: ok('The quiz.', {
            type: 'object',
            properties: { quiz: { anyOf: [ref('Quiz'), ref('StudentQuiz')] } },
          }),
          ...errors(400, 401, 404),
        },
      },
      patch: {
        tags: ['Quizzes'],
        summary: 'Update a quiz (owner, admin)',
        description: 'A published quiz must keep at least one question.',
        security: cookieAuth,
        requestBody: body(quizFields),
        responses: { 200: ok('Quiz updated.', quizData), ...errors(400, 401, 403, 404, 409) },
      },
      delete: action('Quizzes', 'Archive a quiz (owner, admin)', 'Soft delete.', quizData, 409),
    },
    '/quizzes/{id}/publish': {
      parameters: [idParam],
      post: action(
        'Quizzes',
        'Publish a draft (owner, admin)',
        'Needs a question and a lesson that is not archived.',
        quizData,
        409,
      ),
    },
    '/quizzes/{id}/unpublish': {
      parameters: [idParam],
      post: action(
        'Quizzes',
        'Return a published quiz to draft (owner, admin)',
        'Students lose access immediately.',
        quizData,
        409,
      ),
    },
    '/quizzes/{id}/restore': {
      parameters: [idParam],
      post: action(
        'Quizzes',
        'Restore an archived quiz as a draft (owner, admin)',
        'It must be published again before students can see it.',
        quizData,
        409,
      ),
    },

    '/quizzes/{quizId}/attempts': {
      parameters: [{ name: 'quizId', in: 'path', required: true, schema: objectId }],
      post: {
        tags: ['Attempts'],
        summary: 'Start a quiz (student)',
        description:
          'The server sets the times and copies the questions; any body is ignored. If an attempt ' +
          'is already in progress it is returned with 200 and its deadline is unchanged. ' +
          'Fails with 409 `NO_ATTEMPTS_LEFT` once `maxAttempts` is reached.',
        security: cookieAuth,
        responses: {
          200: ok('The attempt already in progress.', attemptData),
          201: ok('Quiz started.', attemptData),
          ...errors(400, 401, 403, 404, 409),
        },
      },
    },
    '/attempts': {
      get: {
        tags: ['Attempts'],
        summary: 'List your own attempts, newest first, without questions (student)',
        security: cookieAuth,
        parameters: [
          ...pageParams,
          { name: 'quizId', in: 'query', schema: objectId },
          {
            name: 'status',
            in: 'query',
            description: '`finished` means submitted or expired.',
            schema: { type: 'string', enum: [...attemptStatus.enum, 'finished'] },
          },
        ],
        responses: {
          200: ok('A page of attempts.', ref('AttemptPage')),
          ...errors(400, 401, 403),
        },
      },
    },
    '/attempts/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Attempts'],
        summary: 'Get or resume your own attempt (student)',
        description:
          'Questions are included only while the attempt is in progress, never with answers.',
        security: cookieAuth,
        responses: { 200: ok('The attempt.', attemptData), ...errors(400, 401, 403, 404) },
      },
    },
    '/attempts/{id}/answers': {
      parameters: [idParam],
      put: {
        tags: ['Attempts'],
        summary: 'Save answers of your active attempt (student)',
        description:
          'Send one or more answers. For each question the highest `clientSeq` wins; lower or ' +
          'equal ones are ignored. Fails with 409 `ATTEMPT_CLOSED` from the deadline on.',
        security: cookieAuth,
        requestBody: body(
          { answers: { type: 'array', minItems: 1, maxItems: 100, items: ref('SavedAnswer') } },
          ['answers'],
        ),
        responses: {
          200: ok('Every answer now stored.', {
            type: 'object',
            properties: { answers: { type: 'array', items: ref('SavedAnswer') } },
          }),
          ...errors(400, 401, 403, 404, 409),
        },
      },
    },
    '/attempts/{id}/submit': {
      parameters: [idParam],
      post: action(
        'Attempts',
        'Submit and grade your attempt (student)',
        'Grades the saved answers; any body is ignored. Submitting again returns the same result.',
        attemptData,
      ),
    },

    '/attempts/{id}/result': {
      parameters: [idParam],
      get: {
        tags: ['Attempts'],
        summary: 'Get a finished attempt with its answers',
        description:
          'For the student who took it, the teacher who owns the quiz, and admins; anyone else ' +
          'gets 404. For students `review` is null unless the quiz shows answers after ' +
          'submission. Fails with 409 `ATTEMPT_IN_PROGRESS` until the attempt is finished.',
        security: cookieAuth,
        responses: {
          200: ok('The result.', {
            type: 'object',
            properties: { attempt: ref('AttemptResult') },
          }),
          ...errors(400, 401, 403, 404, 409),
        },
      },
    },

    '/teacher/results': {
      get: {
        tags: ['Reports'],
        summary: 'List finished attempts on your quizzes, newest first (teacher, admin)',
        description: 'Admins see every quiz. Filters never widen what the user may see.',
        security: cookieAuth,
        parameters: [
          ...pageParams,
          { name: 'quizId', in: 'query', schema: objectId },
          { name: 'studentId', in: 'query', schema: objectId },
          { name: 'passed', in: 'query', schema: { type: 'boolean' } },
          {
            name: 'needsGrading',
            in: 'query',
            schema: { type: 'boolean' },
            description: 'Whether essays still wait for a grade.',
          },
          { ...search, description: "Words in the student's name." },
        ],
        responses: {
          200: ok('A page of results.', {
            type: 'object',
            properties: {
              items: { type: 'array', items: ref('StudentResult') },
              pagination: ref('Pagination'),
            },
          }),
          ...errors(400, 401, 403),
        },
      },
    },
    '/teacher/results/{id}/grades': {
      parameters: [idParam],
      post: {
        tags: ['Reports'],
        summary: 'Grade the essays of a finished attempt (owner, admin)',
        description:
          'Needs one grade for every essay that was answered, and completes the result for good. ' +
          'Fails with 409 `ALREADY_GRADED` afterwards and `ATTEMPT_IN_PROGRESS` before the end.',
        security: cookieAuth,
        requestBody: body(
          {
            grades: {
              type: 'array',
              minItems: 1,
              maxItems: 100,
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['questionId', 'points'],
                properties: {
                  questionId: objectId,
                  points: { type: 'integer', minimum: 0 },
                  comment: { type: 'string', maxLength: 2000 },
                },
              },
            },
          },
          ['grades'],
        ),
        responses: {
          200: ok('Grades saved.', {
            type: 'object',
            properties: { attempt: ref('AttemptResult') },
          }),
          ...errors(400, 401, 403, 404, 409),
        },
      },
    },
    '/teacher/quizzes/{id}/summary': {
      parameters: [idParam],
      get: {
        tags: ['Reports'],
        summary: 'Participation and scores of one quiz (owner, admin)',
        security: cookieAuth,
        responses: {
          200: ok('The summary.', {
            type: 'object',
            properties: { summary: ref('QuizResultsSummary') },
          }),
          ...errors(400, 401, 403, 404),
        },
      },
    },

    '/teacher/quizzes/{quizId}/students/{studentId}/attempts': {
      parameters: [
        { ...idParam, name: 'quizId' },
        { ...idParam, name: 'studentId' },
      ],
      get: {
        tags: ['Reports'],
        summary: "One student's attempt limit for a quiz (owner, admin)",
        description: 'Fails with 404 if the student never took the quiz.',
        security: cookieAuth,
        responses: {
          200: ok('The limit.', attemptLimitData),
          ...errors(400, 401, 403, 404),
        },
      },
      put: {
        tags: ['Reports'],
        summary: 'Set how many extra attempts the student gets (owner, admin)',
        description: 'The total on top of `maxAttempts`, not an addition; 0 takes them back.',
        security: cookieAuth,
        requestBody: body({ extraAttempts: { type: 'integer', minimum: 0, maximum: 20 } }, [
          'extraAttempts',
        ]),
        responses: {
          200: ok('Extra attempts saved.', attemptLimitData),
          ...errors(400, 401, 403, 404),
        },
      },
    },

    '/teacher/quizzes/{id}/analytics': {
      parameters: [idParam],
      get: {
        tags: ['Reports'],
        summary: 'How each question of a quiz was answered, hardest first (owner, admin)',
        description:
          "Uses each student's first finished attempt, of at most the 1000 most recent students.",
        security: cookieAuth,
        parameters: [{ name: 'classId', in: 'query', schema: objectId }],
        responses: {
          200: ok('The analysis.', {
            type: 'object',
            properties: { analytics: ref('QuizAnalytics') },
          }),
          ...errors(400, 401, 403, 404),
        },
      },
    },
    '/teacher/classes/{id}/analytics': {
      parameters: [idParam],
      get: {
        tags: ['Reports'],
        summary: 'Best scores of a class by student and by quiz (owner, admin)',
        description: 'Covers the published quizzes of the class teacher that the class can open.',
        security: cookieAuth,
        responses: {
          200: ok('The analysis.', {
            type: 'object',
            properties: { analytics: ref('ClassAnalytics') },
          }),
          ...errors(400, 401, 403, 404),
        },
      },
    },

    '/achievements': {
      get: {
        tags: ['Achievements'],
        summary: 'Your points, badges, and leaderboards (student)',
        security: cookieAuth,
        responses: {
          200: ok('Points and badges.', {
            type: 'object',
            properties: { achievements: ref('Achievements') },
          }),
          ...errors(401, 403),
        },
      },
    },
    '/classes/{id}/leaderboard': {
      parameters: [idParam],
      get: {
        tags: ['Achievements'],
        summary: 'Points of a class (its students and teacher, admin)',
        description:
          'Only students who chose to be shown appear, and only they see the others: the top 10 ' +
          'and themselves. 404 for students while the leaderboard is off.',
        security: cookieAuth,
        responses: {
          200: ok('The leaderboard.', {
            type: 'object',
            properties: { leaderboard: ref('Leaderboard') },
          }),
          ...errors(400, 401, 403, 404),
        },
      },
    },

    '/question-banks': {
      get: {
        tags: ['Question banks'],
        summary: 'List your question banks without questions (teacher; admin: all)',
        security: cookieAuth,
        parameters: [
          ...pageParams,
          search,
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['active', 'archived'], default: 'active' },
          },
        ],
        responses: {
          200: ok('A page of question banks.', {
            type: 'object',
            properties: {
              items: { type: 'array', items: ref('QuestionBankSummary') },
              pagination: ref('Pagination'),
            },
          }),
          ...errors(400, 401, 403),
        },
      },
      post: {
        tags: ['Question banks'],
        summary: 'Create a question bank (teacher, admin)',
        security: cookieAuth,
        requestBody: body(questionBankFields, ['title']),
        responses: { 201: ok('Created.', questionBankData), ...errors(400, 401, 403) },
      },
    },
    '/question-banks/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Question banks'],
        summary: 'Get a question bank with its answer key (owner, admin)',
        security: cookieAuth,
        responses: { 200: ok('The bank.', questionBankData), ...errors(400, 401, 403, 404) },
      },
      patch: {
        tags: ['Question banks'],
        summary: 'Update a question bank (owner, admin)',
        description: 'Never changes quizzes that copied its questions.',
        security: cookieAuth,
        requestBody: body(questionBankFields),
        responses: { 200: ok('Updated.', questionBankData), ...errors(400, 401, 403, 404, 409) },
      },
      delete: action(
        'Question banks',
        'Archive a question bank',
        'Can be restored.',
        questionBankData,
      ),
    },
    '/question-banks/{id}/restore': {
      parameters: [idParam],
      post: action(
        'Question banks',
        'Restore a question bank',
        'Undoes archiving.',
        questionBankData,
      ),
    },

    '/certificates': {
      get: {
        tags: ['Certificates'],
        summary: 'List your certificates, newest first (student)',
        security: cookieAuth,
        parameters: pageParams,
        responses: {
          200: ok('A page of certificates.', {
            type: 'object',
            properties: {
              items: { type: 'array', items: ref('Certificate') },
              pagination: ref('Pagination'),
            },
          }),
          ...errors(400, 401, 403),
        },
      },
    },
    '/certificates/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Certificates'],
        summary: 'Get a certificate by the id of its attempt',
        description:
          'For the student who earned it, the teacher who owns the quiz, and admins; anyone else gets 404.',
        security: cookieAuth,
        responses: {
          200: ok('The certificate.', {
            type: 'object',
            properties: { certificate: ref('Certificate') },
          }),
          ...errors(400, 401, 403, 404),
        },
      },
    },

    '/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List your notifications, newest first',
        description: 'Notifications are deleted 90 days after they were sent.',
        security: cookieAuth,
        parameters: pageParams,
        responses: {
          200: ok('A page of notifications.', {
            type: 'object',
            properties: {
              items: { type: 'array', items: ref('Notification') },
              pagination: ref('Pagination'),
              unreadCount: { type: 'integer' },
            },
          }),
          ...errors(400, 401, 403),
        },
      },
    },
    '/notifications/unread-count': {
      get: {
        tags: ['Notifications'],
        summary: 'Count your unread notifications',
        security: cookieAuth,
        responses: { 200: ok('The count.', unreadData), ...errors(401, 403) },
      },
    },
    '/notifications/read': {
      post: {
        tags: ['Notifications'],
        summary: 'Mark all your notifications as read',
        security: cookieAuth,
        responses: { 200: ok('How many are still unread.', unreadData), ...errors(401, 403) },
      },
    },
    '/notifications/{id}/read': {
      parameters: [idParam],
      post: {
        tags: ['Notifications'],
        summary: 'Mark one of your notifications as read',
        security: cookieAuth,
        responses: {
          200: ok('How many are still unread.', unreadData),
          ...errors(400, 401, 403, 404),
        },
      },
    },

    '/audit-logs': {
      get: {
        tags: ['Audit'],
        summary: 'List audit events, newest first (admin)',
        security: cookieAuth,
        parameters: [
          ...pageParams,
          {
            name: 'action',
            in: 'query',
            schema: {
              type: 'string',
              enum: [
                'auth.login',
                'auth.login_failed',
                'auth.logout',
                'auth.refresh_reuse_detected',
                'auth.password_changed',
                'user.created',
                'user.updated',
                'user.profile_updated',
                'user.activated',
                'user.deactivated',
                'user.password_reset',
                'subject.created',
                'subject.updated',
                'subject.archived',
                'subject.restored',
                'lesson.created',
                'lesson.updated',
                'lesson.published',
                'lesson.unpublished',
                'lesson.archived',
                'lesson.restored',
              ],
            },
          },
          { name: 'actorId', in: 'query', schema: { type: 'string', pattern: '^[a-f\\d]{24}$' } },
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date-time' } },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date-time' } },
        ],
        responses: {
          200: ok('A page of audit events.', ref('AuditPage')),
          ...errors(400, 401, 403),
        },
      },
    },
  },
  components: {
    securitySchemes: {
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'access_token' },
    },
    schemas: {
      ErrorEnvelope: {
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
      },
      HealthReport: {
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
      },
      User: {
        type: 'object',
        description: 'Public user shape. Password hashes are never returned.',
        properties: {
          id: { type: 'string' },
          firstName: { type: 'string' },
          lastName: { type: 'string' },
          email: { type: 'string', format: 'email' },
          role,
          isActive: { type: 'boolean' },
          mustChangePassword: { type: 'boolean' },
          lastLoginAt: { type: ['string', 'null'], format: 'date-time' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Pagination: {
        type: 'object',
        properties: {
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
          totalPages: { type: 'integer' },
        },
      },
      UserPage: {
        type: 'object',
        properties: { items: { type: 'array', items: ref('User') }, pagination: ref('Pagination') },
      },
      PersonRef: {
        type: ['object', 'null'],
        properties: { id: { type: 'string' }, name: { type: 'string' } },
      },
      Class: {
        type: 'object',
        description: 'Students get only `id`, `name`, `section`, `teacher`, and `hasLeaderboard`.',
        properties: {
          id: { type: 'string' },
          ...classFields,
          teacher: ref('PersonRef'),
          studentCount: { type: 'integer' },
          isArchived: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          students: {
            type: 'array',
            description: 'By last name. Not included in lists.',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                isActive: { type: 'boolean' },
              },
            },
          },
        },
      },
      ClassPage: {
        type: 'object',
        properties: {
          items: { type: 'array', items: ref('Class') },
          pagination: ref('Pagination'),
        },
      },
      Subject: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          ...subjectFields,
          isArchived: { type: 'boolean' },
          createdBy: ref('PersonRef'),
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      SubjectPage: {
        type: 'object',
        properties: {
          items: { type: 'array', items: ref('Subject') },
          pagination: ref('Pagination'),
        },
      },
      LessonSummary: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          type: lessonType,
          category: { type: 'string' },
          subject: {
            type: ['object', 'null'],
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              isArchived: { type: 'boolean' },
            },
          },
          teacher: ref('PersonRef'),
          classes: {
            type: 'array',
            description: 'Staff only. Empty means every student sees the lesson.',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                section: { type: 'string' },
                isArchived: { type: 'boolean' },
              },
            },
          },
          status: lessonStatus,
          publishedAt: { type: ['string', 'null'], format: 'date-time' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Lesson: {
        allOf: [
          ref('LessonSummary'),
          { type: 'object', properties: { content: { type: 'string' } } },
        ],
      },
      LessonPage: {
        type: 'object',
        properties: {
          items: { type: 'array', items: ref('LessonSummary') },
          pagination: ref('Pagination'),
        },
      },
      StudentQuiz: {
        type: 'object',
        description: 'Contains no questions, options, or answers.',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          instructions: { type: 'string' },
          durationSeconds: { type: 'integer' },
          passingScorePercent: { type: 'integer' },
          maxAttempts: { type: 'integer' },
          extraAttempts: {
            type: 'integer',
            description: 'Only for students, when getting one quiz.',
          },
          showAnswersAfterSubmit: { type: 'boolean' },
          awardsCertificate: { type: 'boolean' },
          questionCount: { type: 'integer' },
          totalPoints: { type: 'integer' },
          lesson: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              status: { ...lessonStatus, description: 'Staff only.' },
            },
          },
        },
      },
      QuizSummary: {
        allOf: [
          ref('StudentQuiz'),
          {
            type: 'object',
            properties: {
              teacher: ref('PersonRef'),
              questionsPerAttempt: { type: ['integer', 'null'] },
              questionPoolSize: {
                type: 'integer',
                description: 'All questions of the quiz; questionCount is per attempt.',
              },
              shuffleQuestions: { type: 'boolean' },
              shuffleOptions: { type: 'boolean' },
              status: lessonStatus,
              publishedAt: { type: ['string', 'null'], format: 'date-time' },
              createdAt: { type: 'string', format: 'date-time' },
              updatedAt: { type: 'string', format: 'date-time' },
            },
          },
        ],
      },
      Quiz: {
        description: 'Staff only: includes the answer key.',
        allOf: [
          ref('QuizSummary'),
          {
            type: 'object',
            properties: { questions: { type: 'array', items: ref('QuestionInput') } },
          },
        ],
      },
      QuizPage: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: { anyOf: [ref('QuizSummary'), ref('StudentQuiz')] },
          },
          pagination: ref('Pagination'),
        },
      },
      QuestionInput: {
        type: 'object',
        required: ['type', 'prompt', 'points'],
        properties: {
          id: objectId,
          type: questionType,
          prompt: { type: 'string', minLength: 1, maxLength: 1000 },
          options: {
            type: 'array',
            minItems: 2,
            maxItems: 6,
            description:
              'Only for multiple_choice, where it is required. For true_false the server sets ' +
              'the options `true` and `false`.',
            items: {
              type: 'object',
              required: ['id', 'text'],
              properties: {
                id: { type: 'string', pattern: '^[\\w-]{1,36}$' },
                text: { type: 'string', minLength: 1, maxLength: 300 },
              },
            },
          },
          correctOptionId: {
            type: 'string',
            description:
              'Required for multiple_choice and true_false, and must match one option id.',
          },
          acceptedAnswers: {
            type: 'array',
            minItems: 1,
            maxItems: 10,
            description:
              'Only for fill_blank, where it is required. Any of these is correct. Capital ' +
              'letters and extra spaces are ignored.',
            items: { type: 'string', minLength: 1, maxLength: 200 },
          },
          points: { type: 'integer', minimum: 1, maximum: 100 },
          explanation: { type: 'string', maxLength: 1000 },
        },
      },
      AttemptSummary: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          quiz: {
            type: 'object',
            properties: { id: { type: 'string' }, title: { type: 'string' } },
          },
          attemptNumber: { type: 'integer' },
          status: attemptStatus,
          startedAt: { type: 'string', format: 'date-time' },
          expiresAt: { type: 'string', format: 'date-time' },
          submittedAt: { type: ['string', 'null'], format: 'date-time' },
          result: {
            type: ['object', 'null'],
            description: 'Null until the attempt is finished.',
            properties: {
              earnedPoints: { type: 'integer' },
              totalPoints: { type: 'integer' },
              percentage: { type: ['number', 'null'], description: 'Null while needsGrading.' },
              passed: { type: ['boolean', 'null'], description: 'Null while needsGrading.' },
              needsGrading: {
                type: 'boolean',
                description: 'Essays wait for a grade; earnedPoints is what was earned so far.',
              },
              correctCount: { type: 'integer' },
              answeredCount: { type: 'integer' },
              questionCount: { type: 'integer' },
            },
          },
          hasCertificate: { type: 'boolean', description: 'See `/certificates/{id}`.' },
        },
      },
      QuizAnalytics: {
        type: 'object',
        properties: {
          quiz: {
            type: 'object',
            properties: { id: { type: 'string' }, title: { type: 'string' } },
          },
          studentCount: { type: 'integer' },
          scoredCount: { type: 'integer', description: 'Without those waiting for a grade.' },
          averagePercentage: { type: ['number', 'null'] },
          medianPercentage: { type: ['number', 'null'] },
          medianSeconds: { type: ['integer', 'null'] },
          distribution: {
            type: 'array',
            description: 'Five ranges of 20 percent.',
            items: {
              type: 'object',
              properties: {
                from: { type: 'integer' },
                to: { type: 'integer' },
                count: { type: 'integer' },
              },
            },
          },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                type: questionType,
                prompt: { type: 'string' },
                askedCount: { type: 'integer' },
                answeredCount: { type: 'integer' },
                correctCount: { type: 'integer' },
                averageScore: {
                  type: ['number', 'null'],
                  description: "Average percentage of the question's points.",
                },
                options: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      text: { type: 'string' },
                      isCorrect: { type: 'boolean' },
                      count: { type: 'integer' },
                    },
                  },
                },
                wrongAnswers: {
                  type: 'array',
                  description: 'The 5 most common ones, for fill_blank.',
                  items: {
                    type: 'object',
                    properties: { text: { type: 'string' }, count: { type: 'integer' } },
                  },
                },
              },
            },
          },
        },
      },
      ClassAnalytics: {
        type: 'object',
        properties: {
          class: { type: 'object', properties: { id: { type: 'string' }, ...classFields } },
          quizCount: { type: 'integer' },
          averagePercentage: { type: ['number', 'null'] },
          students: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                ...scoreSummary,
                lastActivityAt: { type: ['string', 'null'], format: 'date-time' },
                attention: { type: ['string', 'null'], enum: ['not_started', 'low_scores', null] },
              },
            },
          },
          quizzes: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, title: { type: 'string' }, ...scoreSummary },
            },
          },
        },
      },
      Achievements: {
        type: 'object',
        properties: {
          points: { type: 'integer', description: 'Best score of each quiz, added up.' },
          quizCount: { type: 'integer' },
          badges: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                description: { type: 'string' },
                target: { type: 'integer' },
                progress: { type: 'integer' },
                earnedAt: { type: ['string', 'null'], format: 'date-time' },
              },
            },
          },
          leaderboards: {
            type: 'array',
            description: 'Classes of the student with a leaderboard.',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                section: { type: 'string' },
              },
            },
          },
          showOnLeaderboards: { type: 'boolean' },
        },
      },
      Leaderboard: {
        type: 'object',
        properties: {
          class: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              section: { type: 'string' },
            },
          },
          hasLeaderboard: { type: 'boolean' },
          isShown: { type: 'boolean', description: 'False hides the entries from the student.' },
          shownCount: { type: ['integer', 'null'] },
          entries: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                rank: { type: 'integer' },
                name: { type: 'string' },
                points: { type: 'integer' },
                isMe: { type: 'boolean' },
              },
            },
          },
          ownPoints: { type: ['integer', 'null'], description: 'Only for students.' },
        },
      },
      QuestionBankSummary: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          questionCount: { type: 'integer' },
          teacher: ref('PersonRef'),
          isArchived: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      QuestionBank: {
        description: 'Staff only: includes the answer key.',
        allOf: [
          ref('QuestionBankSummary'),
          {
            type: 'object',
            properties: { questions: { type: 'array', items: ref('QuestionInput') } },
          },
        ],
      },
      Certificate: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id of the passed attempt.' },
          studentName: { type: 'string' },
          quizTitle: { type: 'string' },
          lessonTitle: { type: 'string' },
          teacherName: { type: 'string' },
          percentage: { type: 'number' },
          earnedAt: { type: 'string', format: 'date-time' },
        },
      },
      Notification: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          type: {
            type: 'string',
            enum: [
              'lesson_published',
              'quiz_published',
              'quiz_graded',
              'extra_attempts',
              'certificate_earned',
              'badge_earned',
              'grading_needed',
            ],
          },
          targetId: {
            type: 'string',
            description:
              'The lesson (lesson_published), attempt (quiz_graded, certificate_earned, badge_earned), or quiz.',
          },
          title: {
            type: 'string',
            description: 'Title of the lesson or quiz, or names of badges.',
          },
          isRead: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      SavedAnswer: {
        type: 'object',
        additionalProperties: false,
        description:
          'Send exactly one of `selectedOptionId` and `text` (for fill_blank and essay; empty to clear it).',
        required: ['questionId', 'clientSeq'],
        properties: {
          questionId: objectId,
          selectedOptionId: { type: 'string', maxLength: 36 },
          text: {
            type: 'string',
            maxLength: 5000,
            description: 'At most 200 characters for fill_blank.',
          },
          clientSeq: { type: 'integer', minimum: 1 },
        },
      },
      Attempt: {
        allOf: [
          ref('AttemptSummary'),
          {
            type: 'object',
            properties: {
              serverTime: { type: 'string', format: 'date-time' },
              answers: {
                type: 'array',
                items: ref('SavedAnswer'),
                description: 'Saved so far. Empty once the attempt is finished.',
              },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: questionType,
                    prompt: { type: 'string' },
                    options: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: { id: { type: 'string' }, text: { type: 'string' } },
                      },
                    },
                    points: { type: 'integer' },
                  },
                },
              },
            },
          },
        ],
      },
      AttemptPage: {
        type: 'object',
        properties: {
          items: { type: 'array', items: ref('AttemptSummary') },
          pagination: ref('Pagination'),
        },
      },
      StudentResult: {
        allOf: [
          ref('AttemptSummary'),
          {
            type: 'object',
            properties: {
              student: {
                type: ['object', 'null'],
                properties: { id: { type: 'string' }, name: { type: 'string' } },
              },
            },
          },
        ],
      },
      AttemptResult: {
        allOf: [
          ref('StudentResult'),
          {
            type: 'object',
            properties: {
              review: {
                type: ['array', 'null'],
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: questionType,
                    prompt: { type: 'string' },
                    options: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: { id: { type: 'string' }, text: { type: 'string' } },
                      },
                    },
                    points: { type: 'integer' },
                    earnedPoints: {
                      type: ['integer', 'null'],
                      description: 'Null while an essay waits for a grade.',
                    },
                    selectedOptionId: { type: ['string', 'null'] },
                    correctOptionId: { type: 'string' },
                    text: { type: 'string', description: 'fill_blank and essay only.' },
                    acceptedAnswers: { type: 'array', items: { type: 'string' } },
                    isCorrect: { type: 'boolean', description: 'Not for essay.' },
                    comment: { type: 'string', description: 'essay only.' },
                    explanation: { type: 'string' },
                  },
                },
              },
              essays: {
                type: 'array',
                description:
                  'When `review` is null: the essays with their points and comments, without explanations.',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: questionType,
                    prompt: { type: 'string' },
                    points: { type: 'integer' },
                    earnedPoints: { type: ['integer', 'null'] },
                    text: { type: 'string' },
                    comment: { type: 'string' },
                  },
                },
              },
            },
          },
        ],
      },
      QuizResultsSummary: {
        type: 'object',
        description:
          'Scores cover every finished attempt without essays to grade and are null when there is none.',
        properties: {
          quiz: {
            type: 'object',
            properties: { id: { type: 'string' }, title: { type: 'string' } },
          },
          studentCount: { type: 'integer', description: 'Students with a finished attempt.' },
          passedStudentCount: {
            type: 'integer',
            description: 'Students who passed at least once.',
          },
          finishedCount: { type: 'integer' },
          needsGradingCount: { type: 'integer' },
          inProgressCount: { type: 'integer' },
          averagePercentage: { type: ['number', 'null'] },
          highestPercentage: { type: ['number', 'null'] },
          lowestPercentage: { type: ['number', 'null'] },
        },
      },
      AuditEvent: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          action: { type: 'string' },
          actor: {
            type: ['object', 'null'],
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              email: { type: 'string' },
            },
          },
          targetType: { type: ['string', 'null'] },
          targetId: { type: ['string', 'null'] },
          metadata: { type: 'object' },
          ip: { type: ['string', 'null'] },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      AuditPage: {
        type: 'object',
        properties: {
          items: { type: 'array', items: ref('AuditEvent') },
          pagination: ref('Pagination'),
        },
      },
    },
    responses: Object.fromEntries(
      [
        [
          400,
          'Validation failed (`VALIDATION_ERROR`, `MALFORMED_JSON`, `INVALID_CURRENT_PASSWORD`).',
        ],
        [
          401,
          'Not signed in or session invalid (`AUTH_REQUIRED`, `TOKEN_EXPIRED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN`, `REFRESH_SUPERSEDED`).',
        ],
        [403, 'Not allowed (`FORBIDDEN`, `ACCOUNT_INACTIVE`, `CORS_REJECTED`).'],
        [404, 'Not found, or not visible to you (`NOT_FOUND`).'],
        [
          409,
          'Conflict (`EMAIL_TAKEN`, `CANNOT_MODIFY_SELF`, `SUBJECT_NAME_TAKEN`, `SUBJECT_ARCHIVED`, `LESSON_INCOMPLETE`, `LESSON_ARCHIVED`, `INVALID_LESSON_STATUS`, `EDIT_CONFLICT`).',
        ],
        [429, 'Rate limit exceeded (`RATE_LIMITED`).'],
      ].map(([code, description]) => [
        `E${code}`,
        { description, content: json(ref('ErrorEnvelope')) },
      ]),
    ),
  },
};
