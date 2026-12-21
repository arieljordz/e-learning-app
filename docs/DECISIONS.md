# Product and Technical Decisions

Decisions approved at the end of Phase 0 (2026-12-21). They resolve the open items in `SRS.md` §8 and the Phase 0 checklist in `ROADMAP.md`. Change a decision only by updating this file and the affected docs/tests together.

## Technical decisions

| ID | Decision | Rationale |
|---|---|---|
| T-01 | **JavaScript** (ES modules) for client and server. | Agreed in Phase 0; JSDoc types where helpful. |
| T-02 | **Zod** for validation. | One library usable on server and client. |
| T-03 | **Same-origin API.** The browser always calls `/api/v1` on the frontend origin: Vite proxies it in development, a Vercel rewrite (`client/vercel.json`) proxies it in production. | Lets the auth cookie be `HttpOnly; Secure; SameSite=Lax` without relying on third-party cookies (blocked by Safari and others). CORS remains as defence in depth with an explicit origin allowlist. |
| T-04 | npm workspaces monorepo: `client/`, `server/`. | One install, one CI pipeline, separate deployables. |
| T-05 | Vitest for both apps; Supertest for API; `mongodb-memory-server` (pinned to MongoDB 8.0.x) for DB-backed tests. | Tests never touch a developer or production database. |
| T-06 | Express 5, Mongoose 9, React 19, React Router 7, Tailwind CSS 4, Vite 8. | Current stable releases at project start. |
| T-07 | Logging with pino; credentials, cookies, and tokens are redacted. | Structured logs per SRS §5 observability. |
| T-08 | `/api/v1/health` is a **readiness** check (200 healthy / 503 degraded when MongoDB is unreachable). `/api/v1/health/live` is a **liveness** check with no dependency checks. | Platforms can restart on liveness without flapping on DB blips. |
| T-09 | The API starts serving even if MongoDB is down and keeps reporting `degraded`. | Clear operational signal instead of a crash loop. |
| T-10 | Branch strategy: `main` is always releasable; work happens on short-lived `feature/<phase>-<topic>` (or `fix/<topic>`) branches merged by pull request after CI passes. | Simple trunk-based flow for a small team. |

## Product decisions (MVP defaults)

| ID | Topic | Decision |
|---|---|---|
| P-01 | Registration | No public self-registration. Admins create teacher and student accounts. `/auth/register` is not exposed in MVP. |
| P-02 | Subjects | Shared catalog. Admins and teachers can create subjects; only the creator or an admin can edit or archive one. |
| P-03 | Lesson visibility | Any **published** lesson is visible to all **active** students. Class enrollment/assignment is Version 2. |
| P-04 | Teacher result scope | Teachers see attempts on quizzes they own. Admins see all. |
| P-05 | Lesson kinds | `lesson.type`: `lesson` \| `story` \| `topic`, plus an optional free-text `category`. |
| P-06 | Deletion | Lessons, quizzes, and subjects are **archived** (soft delete). Hard deletion requires an explicit admin action and is not in MVP. |
| P-07 | Content format | Rich text authored with a TipTap-style editor, stored as **sanitized HTML** (server-side allowlist on write; safe rendering on read). Image upload is post-MVP (Cloudinary). |
| P-08 | Quizzes per lesson | A lesson may have one or more quizzes. |
| P-09 | Retakes | Per-quiz `maxAttempts` (default **1**). At most **one `in_progress` attempt** per student per quiz, enforced by a partial unique index. |
| P-10 | Answer reveal | Per-quiz `showAnswersAfterSubmit` (default `false`). Correct answers and explanations are only returned for finalized attempts when it is `true`. |
| P-11 | Autosave ordering | Each saved answer carries a client-generated, per-question increasing `clientSeq`. The server keeps the answer with the highest `clientSeq` and ignores older writes. |
| P-12 | Deadline boundary | Answer saves are accepted only while `serverNow < expiresAt`. **Submit** accepts a 2-second network grace (`serverNow < expiresAt + 2s`) but grades only answers saved by that point. All times are server UTC. |
| P-13 | Expired attempts | Finalized lazily on any access (read, save, submit, listing) plus a periodic sweep in the API process. Finalization is atomic and idempotent. |
| P-14 | Scoring | Unanswered = 0 points. `percentage = round(earned / total * 100, 2)`. `passed = percentage >= passingScorePercent`. A quiz with zero total points cannot be published. |
| P-15 | Activity monitoring | An `auditLogs` collection (actor, action, target, timestamp) is introduced with Phase 2 and extended in later phases. |
| P-16 | Student progress | Derived from attempts in MVP; the `studentProgress` collection is added when explicit lesson-completion tracking is needed. |
| P-17 | Redux scope | Redux Toolkit holds the auth session only; other state is local or fetched per page. Tokens are never stored client-side. |
| P-18 | Lesson read time vs quiz time | Separate. The quiz timer starts only when the student selects **Start Quiz**. |

## Still to confirm before Phase 8

- Data retention and deletion rules for student records.
- Production hosting accounts (Vercel, Render/Railway, Atlas) and the API host used in `client/vercel.json`.
