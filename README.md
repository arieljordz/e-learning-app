# MERN E-Learning Platform

A teacher-managed e-learning platform where teachers create lessons and quizzes, and students read learning materials, complete timed assessments, and view their results.

## Product workflow

**Teacher:** Create subject → Create lesson/story → Create quiz and questions → Configure timer and passing score → Publish.

**Student:** Browse assigned/available lesson → Read content → Start quiz → Answer questions → Submit → View result.

**System:** Validate attempts → Enforce time limits → Grade objective questions → Store results → Report progress.

## Technology stack

- Frontend: React + Vite
- UI: Tailwind CSS
- State management: Redux Toolkit (use only where shared state is needed)
- Backend: Node.js + Express
- Database: MongoDB Atlas + Mongoose
- Authentication: JWT in secure, HTTP-only cookies where practical; bcrypt password hashing
- Validation: Zod or Joi
- API documentation: OpenAPI / Swagger
- Testing: Vitest or Jest, React Testing Library, Supertest, Playwright
- Deployment: Render, as one web service (the API also serves the built website)

## Documentation

- [Software Requirements Specification](docs/SRS.md)
- [Development roadmap](docs/ROADMAP.md)
- [System architecture](docs/ARCHITECTURE.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [API specification](docs/API_SPECIFICATION.md)
- [Security and testing](docs/SECURITY_AND_TESTING.md)
- [Deployment and operations](docs/DEPLOYMENT.md)
- [Product and technical decisions](docs/DECISIONS.md)
- [Claude Code instructions](CLAUDE.md)

## MVP scope

1. Authentication and role-based access for Admin, Teacher, and Student.
2. Subject management.
3. Teacher-owned lesson/story CRUD and publishing.
4. Quiz and question management.
5. Multiple-choice and true/false question types.
6. Configurable timed quiz attempts.
7. Server-side answer evaluation and scoring.
8. Student result history and basic teacher reporting.

## Important product decisions

- Lesson reading time and quiz time are separate concepts. The MVP timer applies to the quiz after the student selects **Start Quiz**.
- Students must not receive correct answers or scoring keys before submission.
- Quiz attempts store snapshots of the question text, choices, point values, and grading configuration so later edits do not rewrite historical results.
- The backend is authoritative for attempt status, deadlines, and scores.
- Start with a modular monolith, not microservices.

- Full list of approved decisions: [docs/DECISIONS.md](docs/DECISIONS.md).

## Project structure

```text
client/   React 19 + Vite + Tailwind 4 + React Router 7 + Redux Toolkit
  src/app/        App, router, store
  src/components/ Reusable UI (buttons, fields, dialogs, lists)
  src/features/   Feature modules (auth, system, ...)
  src/layouts/    Public and role dashboards (admin/teacher/student)
  src/pages/      Route pages
  src/services/   API client and service modules (all HTTP calls live here)
server/   Express 5 + Mongoose 9 + Zod
  src/config/     env validation, logger, MongoDB connection
  src/middleware/ error handler, 404, validation, rate limit, request logging, website files
  src/modules/    Feature modules (routes, controller, service, tests)
  src/docs/       OpenAPI document
  src/app.js      App factory (no side effects; used by tests)
  src/server.js   Process entry: listen, connect DB, graceful shutdown
e2e/      Playwright browser tests
  support/        Test server, test accounts, helpers
  tests/          The tests
```

## Getting started

Prerequisites: Node.js 20.19+ (22 recommended) and MongoDB (local service or an Atlas dev cluster).

```bash
npm install
cp server/.env.example server/.env   # then set MONGODB_URI and JWT_ACCESS_SECRET
cp client/.env.example client/.env

# Create the first admin (no public sign-up). Set SEED_ADMIN_EMAIL and
# SEED_ADMIN_PASSWORD in server/.env (or the shell) first.
npm run create-admin -w server

npm run dev:server   # API on http://localhost:5000/api/v1
npm run dev:client   # UI on http://localhost:5173 (proxies /api to the API)
```

### Import content

Files in `server/content/*.js` each export one subject with its lessons and quizzes. The folder is ignored by Git because it holds the answer keys. Set `SEED_TEACHER_EMAIL` and, for a new account, a temporary `SEED_TEACHER_PASSWORD` in `server/.env`, then:

```bash
npm run import-content:review -w server   # writes server/content/review.html; no database
npm run import-content -w server          # shows what would be added; writes nothing
npm run import-content:apply -w server    # adds it to the database in MONGODB_URI
```

Lessons and quizzes are added as drafts for the teacher to publish. Existing items are matched by title and never changed. Remove the password from `server/.env` afterwards.

### Back up and restore

**In the app:** admins open **Backup** (`/admin/backup`) to download all data as one file, or to replace all data with that of a backup. Restoring leads through four steps: choose and check a file, compare the numbers of records, download how things are now, and type RESTORE. Choosing a file changes nothing, so it is also how to check a backup.

**On the command line**, for recovery after losing everything:

```bash
npm run backup -w server                                # saves to backups/, which Git ignores
npm run restore -w server -- <file> <new database>      # only into an empty database
```

`backup` reads the database in `MONGODB_URI`. `restore` takes the name of a new database on the same server, or a full `mongodb://` address, and refuses one with anything in it. Afterwards, set `MONGODB_URI` to the new database. The command's files include admin accounts. A file downloaded from the app doesn't, so restoring one this way needs `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `server/.env` to create an admin.

Backup files hold private data and password hashes: keep them safe. They don't contain lesson images, which are at Cloudinary, or the settings in `server/.env`. Details and limits: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#backups).

Useful URLs:

- UI: http://localhost:5173
- Health (readiness): http://localhost:5173/api/v1/health
- Liveness: http://localhost:5173/api/v1/health/live
- Sign in: http://localhost:5173/login (admins manage accounts at /admin/users)
- Swagger UI: http://localhost:5173/api/v1/docs/
- OpenAPI JSON: http://localhost:5173/api/v1/openapi.json

Quality checks (all workspaces):

```bash
npm run lint
npm test            # server tests start an in-memory MongoDB 8.0; no local DB needed
npm run build
npm run format:check
```

Browser tests (Playwright):

```bash
npx playwright install chromium   # once, and again after updating Playwright
npm run test:e2e                  # all tests, without a visible browser
npm run test:e2e:ui               # choose tests and watch them step by step
```

They build the website and start their own servers on ports 5100 to 5102 with in-memory databases, so they never use `server/.env` or touch real data. Failed tests leave a trace in `e2e/test-results`.

To try the production setup, run `npm run build` and start the server with `NODE_ENV=production` and a test database: it then serves the website too. In development it never does, even when `client/dist` exists.

On Windows, if `npm install` ever leaves out native bindings (error mentioning `@rolldown/binding-...`), delete `node_modules` and `package-lock.json` and run `npm install` again. This is a known npm optional-dependency bug.
