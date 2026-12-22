# Product and Technical Decisions

Decisions approved at the end of Phase 0 (2026-12-21). They resolve the open items in `SRS.md` §8 and the Phase 0 checklist in `ROADMAP.md`. Change a decision only by updating this file and the affected docs/tests together.

## Technical decisions

| ID | Decision | Rationale |
|---|---|---|
| T-01 | **JavaScript** (ES modules) for client and server. | Agreed in Phase 0; JSDoc types where helpful. |
| T-02 | **Zod** for validation. | One library usable on server and client. |
| T-03 | **Same-origin API.** The browser always calls `/api/v1` on the frontend origin: Vite proxies it in development, a rewrite rule on the Render static site proxies it in production. | Lets the auth cookie be `HttpOnly; Secure; SameSite=Lax` without relying on third-party cookies (blocked by Safari and others). CORS remains as defence in depth with an explicit origin allowlist. |
| T-04 | npm workspaces monorepo: `client/`, `server/`. | One install, one CI pipeline, separate deployables. |
| T-05 | Vitest for both apps; Supertest for API; `mongodb-memory-server` (pinned to MongoDB 8.0.x) for DB-backed tests. | Tests never touch a developer or production database. |
| T-06 | Express 5, Mongoose 9, React 19, React Router 7, Tailwind CSS 4, Vite 8. | Current stable releases at project start. |
| T-07 | Logging with pino; credentials, cookies, and tokens are redacted. | Structured logs per SRS §5 observability. |
| T-08 | `/api/v1/health` is a **readiness** check (200 healthy / 503 degraded when MongoDB is unreachable). `/api/v1/health/live` is a **liveness** check with no dependency checks. | Platforms can restart on liveness without flapping on DB blips. |
| T-09 | The API starts serving even if MongoDB is down and keeps reporting `degraded`. | Clear operational signal instead of a crash loop. |
| T-10 | Branch strategy: `main` is always releasable; work happens on short-lived `feature/<phase>-<topic>` (or `fix/<topic>`) branches merged by pull request after CI passes. | Simple trunk-based flow for a small team. |
| T-11 | Passwords hashed with **bcryptjs** (cost 12; 4 in tests). Policy: at least 8 characters, at most 72 bytes (bcrypt limit; longer input is rejected, not truncated). No composition rules (NIST SP 800-63B). | Same algorithm and hash format as native bcrypt, without a native build step (native modules have been unreliable on this Windows setup). |
| T-12 | **Sessions:** a 15-minute HS256 access JWT in an HTTP-only cookie (path `/`), plus a 7-day opaque refresh token in an HTTP-only cookie limited to `/api/v1/auth`, stored only as a SHA-256 hash in `sessions`. Refresh rotates the token. Reusing a rotated token more than 30 s later revokes all of the user's sessions; within 30 s it returns `REFRESH_SUPERSEDED` (a benign multi-tab race). | Short-lived credentials with revocable sessions (SECURITY_AND_TESTING §1). |
| T-13 | Every authenticated request re-reads the user from MongoDB. The **database role is authoritative** (the token's role claim is ignored). Deactivation applies immediately, and tokens issued before `passwordChangedAt` are rejected. | Role changes, deactivation, and password changes take effect without waiting for token expiry. Cost: one indexed read per request. |
| T-14 | Known gap: after a single-session logout, a stolen access token stays valid for up to 15 minutes. Password change and deactivation close this gap. | Accepted trade-off to avoid a session lookup on every request. Revisit if needed. |
| T-15 | CSRF: SameSite=Lax cookies, a same-origin API, JSON-only bodies, and the CORS allowlist rejecting foreign `Origin` headers (403). No state changes on GET. | Covers browser CSRF without a token library. |
| T-16 | Login rate limit: `AUTH_RATE_LIMIT_MAX` **failed** attempts per account and IP per window (default 10 per 15 min), and 10 times as many per IP across all accounts; successful sign-ins are not counted. In-memory store, so use a shared store (e.g. Redis) if the API scales horizontally. | Slows password guessing without locking out a class that shares one address. |
| T-17 | Unknown email and wrong password return the same 401 and take the same time (a dummy bcrypt comparison runs for unknown emails). `ACCOUNT_INACTIVE` is only revealed after a correct password. | Prevents account enumeration. |
| T-18 | **Rich text:** TipTap editor in the client; `sanitize-html` allowlist on every server write; `DOMPurify` with the same allowlist on render. No styles or classes; images and embeds only as described in P-43. Links must be absolute `http(s)` or `mailto` and always get `rel="noopener noreferrer nofollow"`. | The server is the control; the second pass protects unsaved previews and any bad stored data. No installed library covered this. |
| T-19 | Pages beyond login, dashboard, and profile are separate lazy-loaded chunks. | Students never download the editor (about 130 kB gzipped). |
| T-20 | Overlapping writes to a lesson return 409 `EDIT_CONFLICT`. An edit based on an older page load is **not** detected: the last save wins. | Enough for single-owner lessons. Revisit if co-editing is added. |
| T-21 | **Visitor address:** in production the API uses the address in `cf-connecting-ip` (setting `CLIENT_IP_HEADER`), not `X-Forwarded-For`. The API can also be reached directly, with the same sign-in, permission, and rate-limit rules. | Requests pass several Render proxies, so the last `X-Forwarded-For` entry is a proxy shared by many visitors. Cloudflare sets `cf-connecting-ip` and refuses forged values, on both services. Replaces the shared secret planned for Vercel. |
| T-22 | The website's Content Security Policy allows only its own scripts, plus Cloudinary for lesson images and YouTube's player for videos (P-43). Inline styles are allowed because the editor needs them. | Limits the damage of an XSS bug. |

## Product decisions (MVP defaults)

| ID | Topic | Decision |
|---|---|---|
| P-01 | Registration | No public self-registration. Admins create teacher and student accounts. `/auth/register` is not exposed in MVP. |
| P-02 | Subjects | Shared catalog. Admins and teachers can create subjects; only the creator or an admin can edit or archive one. |
| P-03 | Lesson visibility | Any **published** lesson is visible to all **active** students. Version 2 can limit a lesson to classes (P-39). |
| P-04 | Teacher result scope | Teachers see attempts on quizzes they own. Admins see all. |
| P-05 | Lesson kinds | `lesson.type`: `lesson` \| `story` \| `topic`, plus an optional free-text `category`. |
| P-06 | Deletion | Lessons, quizzes, and subjects are **archived** (soft delete). Hard deletion requires an explicit admin action and is not in MVP. |
| P-07 | Content format | Rich text authored with a TipTap-style editor, stored as **sanitized HTML** (server-side allowlist on write; safe rendering on read). Images and videos: P-43. |
| P-08 | Quizzes per lesson | A lesson may have one or more quizzes. |
| P-09 | Retakes | Per-quiz `maxAttempts` (default **1**). At most **one `in_progress` attempt** per student per quiz, enforced by a partial unique index. |
| P-10 | Answer reveal | Per-quiz `showAnswersAfterSubmit` (default `false`). Correct answers and explanations are only returned for finalized attempts when it is `true`. |
| P-11 | Autosave ordering | Each saved answer carries a client-generated, per-question increasing `clientSeq`. The server keeps the answer with the highest `clientSeq` and ignores older writes. |
| P-12 | Deadline boundary | Answer saves are accepted only while `serverNow < expiresAt`. **Submit** accepts a 2-second network grace (`serverNow < expiresAt + 2s`) but grades only answers saved by that point. All times are server UTC. |
| P-13 | Expired attempts | Finalized lazily on any access (read, save, submit, listing) plus a periodic sweep in the API process. Finalization is atomic and idempotent. |
| P-14 | Scoring | Unanswered = 0 points. `percentage = round(earned / total * 100, 2)`. `passed = percentage >= passingScorePercent`. A quiz with zero total points cannot be published. |
| P-15 | Activity monitoring | **Implemented (Phase 2).** `auditLogs` records sign-ins, failed sign-ins, sign-outs, token-reuse detection, password changes, and user create/update/activate/deactivate/reset. Admins view it at Admin → Activity. Phase 3 added subject and lesson events. |
| P-16 | Student progress | Derived from attempts in MVP; the `studentProgress` collection is added when explicit lesson-completion tracking is needed. |
| P-19 | First admin | Created with `npm run create-admin -w server` (reads `SEED_ADMIN_*` env vars, idempotent, never prints the password). |
| P-20 | Temporary passwords | Admin-created and admin-reset accounts have `mustChangePassword`. The UI forces /change-password before anything else. Admins cannot change their own role or status, or reset their own password through the admin endpoint. |
| P-21 | Archived subjects | Existing lessons keep their status and stay readable. No lesson can be added, moved, or published there. |
| P-22 | Lesson status | New and restored lessons are drafts. Edits to a published lesson are live on save. |
| P-23 | Quiz ownership | A quiz belongs to its lesson's teacher, even when an admin creates it. |
| P-24 | Questions before an attempt | Students see quiz settings and totals only. Questions are delivered with an attempt, never with answers, so the timer can't be bypassed. |
| P-25 | Quiz editing | Edits to a published quiz are live on save; started attempts will grade against their snapshot. Quizzes are hidden while their lesson is not published. |
| P-26 | Starting attempts | Built in Phase 5 instead of 6, because questions are delivered only with an attempt (P-24). Starting again resumes the active attempt. Expired attempts count toward `maxAttempts`. |
| P-27 | Autosave in the client | Each choice is saved at once, one request at a time. Typed answers are saved every second while typing, and at once when the student leaves the field or the page; up to a second of typing can be lost at the deadline. Failed saves are retried every 3 seconds. `clientSeq` follows the clock, so the later choice wins across tabs. The page submits by itself at zero. |
| P-28 | Score visibility | Students always see their totals after finishing. Which answers were right depends on `showAnswersAfterSubmit` (P-10), as it was when the attempt started. |
| P-29 | Quiz statistics | The average covers every finished attempt, not only each student's best. A student counts as passed after passing once. |
| P-30 | Student identity in reports | Teachers see names, not email addresses. |
| P-31 | Content import | `npm run import-content -w server` adds subjects, lessons, and quizzes from files, using the same validation and services as the API. Lessons and quizzes start as drafts. Existing items are matched by title and never changed; archived ones are skipped. Content files hold answer keys, so Git ignores them. |
| P-32 | Fill in the blank | One typed answer per question, compared with up to 10 accepted answers. Capital letters, extra spaces, and quote style are ignored; spelling, accents, and other punctuation count. No partial points. A cleared answer counts as unanswered. |
| P-17 | Redux scope | Redux Toolkit holds the auth session only; other state is local or fetched per page. Tokens are never stored client-side. |
| P-18 | Lesson read time vs quiz time | Separate. The quiz timer starts only when the student selects **Start Quiz**. |
| P-33 | Interface | Students are designed for phones first, staff for laptops, and every feature works on both. In a quiz, **Next** becomes **Review** on the last question; submitting is only possible from the review, which lists unanswered questions. Leaving a quiz does not stop its timer. |
| P-34 | Interface packages | `lucide-react` (icons) and `@fontsource-variable/atkinson-hyperlegible-next` (font, OFL). The font is self-hosted because the content security policy allows only our own files. |
| P-35 | Left for later | Lesson completion tracking and overall student averages. |
| P-36 | Installable app | The site can be installed (PWA) but needs a connection: without one it shows an offline page. Lessons, answers, and API responses are never stored on the device. The service worker is hand-written, without an added package. |
| P-37 | Appearance | Light, dark, or same as the device, which is the default. The choice is saved on the device, not in the account, so it also works before sign-in and needs no API change. |
| P-38 | Classes | A class has a name, an optional section, one teacher, and up to 200 students. Only teachers create classes; admins can manage all of them. Teachers find students by name or complete email address and see names only. Students see their active classes, not their classmates. Removing a student or archiving a class keeps all results. P-39 covers which lessons a class sees. |
| P-39 | Lesson assignments | A lesson is for every student unless it is assigned to classes; then only students in one of those classes, while the class is active, can see it and its quizzes. Only active classes of the lesson's own teacher can be chosen. Archiving a lesson's only class hides the lesson; it never opens it to everyone. A student who loses access can finish an attempt already started and keeps their results. Students are not told which classes a lesson is assigned to. |
| P-40 | Question randomization | Two settings per quiz, both off by default: shuffle the questions, and shuffle multiple-choice options. The server draws the order once, when an attempt starts, and stores it with the attempt. Reloading keeps it, a retake gets a new one, and the review shows the order the student saw. True/false options stay in place. Every student still gets all questions, so scores compare fairly. |
| P-41 | Extra attempts | A quiz's teacher or an admin can give one student up to 20 attempts on top of `maxAttempts`, and take back unused ones. Only for students who have taken the quiz at least once. Earlier attempts and results are kept, and every attempt counts in the quiz's averages. Each change is in the audit log. |
| P-42 | Essays | An `essay` question has no answer key; answers can be up to 5,000 characters. After the quiz, the other questions are graded as usual and the attempt waits for the quiz's teacher or an admin to grade its essays. Until then it has points so far but no percentage or pass/fail, and it is left out of averages and pass counts. All essays are graded at once, with whole points and an optional comment, and grades are final. Empty essays earn 0 and need no grading. An essay counts as correct with full points. Students always see their own essays, points, and comments; the model answer (`explanation`) follows P-10. Each grading is in the audit log, without the essay or comment. |
| P-43 | Lesson images and videos | Teachers upload images (JPG, PNG, WebP, or GIF, up to 10 MB) from the editor straight to the owner's Cloudinary account; the API only signs each upload, so files never pass through it. Images are shrunk to at most 1600 pixels per side and need a description. Videos are YouTube links, played by YouTube's privacy-enhanced player; there are no video uploads. Lessons accept images only from Cloudinary and frames only from that player. Anyone who has an image's address can open it, also when the lesson is a draft or for one class, so images must not show private information. Removing an image from a lesson doesn't delete it from Cloudinary. A lesson with only an image or a video can be published. |

## Still to confirm before going live

- Data retention and deletion rules for student records.
- A separate production database before real students use the site. Development and production currently share one, by choice of the owner.
