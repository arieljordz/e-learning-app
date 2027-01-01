# REST API Specification

Base path: `/api/v1`

All protected endpoints require authentication. Role and resource ownership checks are enforced by the API. Exact request/response schemas should be added to Swagger/OpenAPI during implementation.

Implemented endpoints are documented in OpenAPI at `/api/v1/docs` (Swagger UI) and `/api/v1/openapi.json`.

## System (implemented in Phase 1)

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Readiness: 200 `{ status: "ok" }` when API and MongoDB are healthy, 503 `{ status: "degraded" }` otherwise |
| GET | `/health/live` | Public | Liveness: 200 whenever the process is up |

All `/api/v1` routes share a rate limit (default 300 requests per 15 minutes per IP; returns 429 `RATE_LIMITED`). `/attempts` has its own limit, 20 times higher, because every answer is saved and a class may share one IP. Failed sign-ins are limited per account and IP, and 10 times higher per IP. Responses are sent with `Cache-Control: no-store`. In production, requests that bypass the website get 403 `DIRECT_ACCESS_REFUSED`, except health checks ([DEPLOYMENT.md](DEPLOYMENT.md)). Error codes currently produced: `NOT_FOUND`, `VALIDATION_ERROR`, `MALFORMED_JSON`, `PAYLOAD_TOO_LARGE`, `INVALID_ID`, `DUPLICATE_RESOURCE`, `CORS_REJECTED`, `DIRECT_ACCESS_REFUSED`, `RATE_LIMITED`, `INTERNAL_ERROR`.

## Authentication

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| ~~POST~~ | ~~`/auth/register`~~ | Not implemented | No public registration (DECISIONS P-01); admins use `POST /users` |
| POST | `/auth/login` | Public (rate-limited) | Authenticate; sets HTTP-only cookies |
| POST | `/auth/refresh` | Refresh cookie | Rotate refresh token, issue new access token |
| POST | `/auth/logout` | Anyone | Revoke this session and clear cookies |
| GET | `/auth/me` | Authenticated | Current user |
| PATCH | `/users/me` | Authenticated | Update permitted profile fields |
| PATCH | `/users/me/password` | Authenticated | Change password |

## Users

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/users` | Admin | List users |
| POST | `/users` | Admin | Create user |
| GET | `/users/:id` | Admin or permitted self | Get user |
| PATCH | `/users/:id` | Admin or permitted self | Update permitted fields |
| PATCH | `/users/:id/status` | Admin | Activate/deactivate (not yourself) |
| PATCH | `/users/:id/password` | Admin | Set a temporary password; forces change at next sign-in |

## Audit log

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/audit-logs` | Admin | Paginated security events; filter by `action`, `actorId`, `from`, `to` |

Authentication, users, and audit endpoints are implemented (Phase 2). Request and response schemas, error codes, and cookie behavior are documented in OpenAPI at `/api/v1/docs`.

## Backup

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/backup/download` | Admin + password | Stream all data as a gzipped JSON Lines file |
| POST | `/backup/uploads` | Admin | Send a backup file to be checked; changes nothing |
| GET | `/backup/uploads/:id` | Admin who sent it | Outcome of the check, and record counts now and in the backup |
| DELETE | `/backup/uploads/:id` | Admin who sent it | Remove the file |
| POST | `/backup/restores` | Admin + password | Replace all data; needs `confirmation: "RESTORE"` and a download with this `uploadId` first |
| GET | `/backup/restores/:id` | Admin | Progress and outcome |

During a restore, every other change is answered with 503 `CHANGES_PAUSED`. Every API answer has an `X-Data-Version` header, which changes when a backup was restored.

## Subjects

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/subjects` | Authenticated | List subjects (students: active only); `q`, `status`, pagination |
| POST | `/subjects` | Teacher/Admin | Create subject |
| GET | `/subjects/:id` | Authenticated | Subject detail |
| PATCH | `/subjects/:id` | Owner/Admin | Update subject |
| DELETE | `/subjects/:id` | Owner/Admin | Archive (soft delete) |
| POST | `/subjects/:id/restore` | Owner/Admin | Restore an archived subject |

## Classes

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/classes` | Authenticated | List own classes (admin: all; student: active ones they are in); `q`, `status`, `teacherId`, pagination |
| POST | `/classes` | Teacher | Create class (`name`, `section`, `hasLeaderboard`) |
| GET | `/classes/:id` | Owner/Admin/Enrolled student | Get class |
| PATCH | `/classes/:id` | Owner/Admin | Update name, section, or `hasLeaderboard` |
| DELETE | `/classes/:id` | Owner/Admin | Archive (soft delete) |
| POST | `/classes/:id/restore` | Owner/Admin | Restore an archived class |
| GET | `/classes/:id/candidates` | Owner/Admin | Active students not in the class; `q`, pagination |
| POST | `/classes/:id/students` | Owner/Admin | Enroll 1–100 students (`studentIds`) |
| POST | `/classes/:id/students/new` | Owner/Admin | Create a student account (`firstName`, `lastName`, `email`) and enroll it |
| POST | `/classes/:id/students/:studentId/password-reset` | Owner/Admin who created the account | Set a new temporary password |
| DELETE | `/classes/:id/students/:studentId` | Owner/Admin | Remove a student |

- **Visibility:** anything outside your scope is 404. Students get `id`, `name`, `section`, `teacher`, and `hasLeaderboard` only, never their classmates (except on a leaderboard, see Achievements). Staff see student names, not email addresses.
- **Searching students:** every word of `q` must be in the name; a complete email address also finds its owner.
- **Enrolling** adds all given students or none: each must be an active student account. Repeating is harmless.
- **Creating a student** creates and enrolls the account, or does neither. The server sets the role and generates the temporary password, which is returned once in `{ student, temporaryPassword }`. 409 `EMAIL_TAKEN` if the email is registered; 429 `RATE_LIMITED` after 100 accounts by one teacher in an hour.
- **Resetting a password** returns the same shape and signs the student out. It needs an active student account that you created (`canResetPassword` in the class's `students`); otherwise 403.
- **Conflicts (409):** `CLASS_NAME_TAKEN` (same teacher, name, and section), `CLASS_FULL` (more than 200 students), `CLASS_ARCHIVED` (restore it before changing it).

## Lessons

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/lessons` | Authenticated | List accessible lessons without `content`; `q`, `subjectId`, `teacherId`, `type`, `status`, `sort`, pagination |
| POST | `/lessons` | Teacher/Admin | Create lesson |
| GET | `/lessons/:id` | Authorized user | Get lesson |
| PATCH | `/lessons/:id` | Owner/Admin | Update lesson |
| DELETE | `/lessons/:id` | Owner/Admin | Archive (soft delete) |
| POST | `/lessons/:id/publish` | Owner/Admin | Publish lesson |
| POST | `/lessons/:id/unpublish` | Owner/Admin | Return to draft |
| POST | `/lessons/:id/restore` | Owner/Admin | Restore an archived lesson as a draft |

Subject and lesson endpoints are implemented (Phase 3).

- **Visibility:** students see published lessons that are for everyone or assigned to an active class they are in, teachers their own lessons, admins all. Anything outside that scope is 404. A teacher changing another teacher's subject gets 403, because subjects are visible to everyone.
- **Assigning:** `classIds` (at most 50) on create and update; `[]` means every student. New ones must be active classes of the lesson's teacher (400 otherwise). Staff responses include `classes`; student responses don't. The same rule covers a lesson's quizzes and starting attempts. Attempts already started can still be finished.
- **Status:** `draft → published → draft`, any status `→ archived`, and `archived → draft`. Other changes return 409 `INVALID_LESSON_STATUS`; repeating one that already applied succeeds without effect.
- **Images and videos:** `content` keeps `<img>` only from `https://res.cloudinary.com/<cloud>/image/upload/`, and `<iframe>` only for YouTube videos, rebuilt to use the `youtube-nocookie.com` player. Everything else is removed without an error.
- **Uploading:** `POST /media/image-uploads` (Teacher/Admin) returns `upload` with a `url` and signed `fields`. The browser posts them with the image as `file` to that address within an hour. 409 `UPLOADS_NOT_CONFIGURED` without a Cloudinary account.
- **Publishing** needs text, an image, or a video (`LESSON_INCOMPLETE`) and an active subject (`SUBJECT_ARCHIVED`). Archived lessons can't be edited (`LESSON_ARCHIVED`).
- **Other conflicts (409):** `SUBJECT_NAME_TAKEN`, `EDIT_CONFLICT` (overlapping writes to one lesson).
- `/lessons`, `/quizzes`, `/attempts`, and `/teacher/results` accept request bodies up to 1 MB; every other route keeps `JSON_BODY_LIMIT`.

## Quizzes

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/quizzes` | Teacher/Admin | List own (admin: all) quizzes without questions; `q`, `status`, pagination |
| GET | `/lessons/:lessonId/quizzes` | Authorized user | List quizzes for lesson |
| POST | `/lessons/:lessonId/quizzes` | Teacher/Admin | Create quiz |
| GET | `/quizzes/:id` | Authorized user | Get safe quiz representation |
| PATCH | `/quizzes/:id` | Owner/Admin | Update quiz |
| DELETE | `/quizzes/:id` | Owner/Admin | Archive/delete quiz |
| POST | `/quizzes/:id/publish` | Owner/Admin | Publish quiz |
| POST | `/quizzes/:id/unpublish` | Owner/Admin | Return to draft |
| POST | `/quizzes/:id/restore` | Owner/Admin | Restore an archived quiz as a draft |

Student quiz responses must omit correct answers, answer keys, and grading metadata.

**Shuffling:** `shuffleQuestions` and `shuffleOptions` (default `false`) give every new attempt its own order. The order is drawn when the attempt starts and stays the same on reload and in the review. True/false options are never shuffled. Student quiz responses don't include these settings.

**Random selection:** with `questionsPerAttempt` (default `null`: all), each new attempt gets that many questions, drawn by the server. The quiz needs at least that many, all with the same points; otherwise 400. `questionCount` and `totalPoints` are then those of one attempt, and staff also get `questionPoolSize`.

**Certificates:** with `awardsCertificate` (default `false`), passing an attempt that starts from then on earns a certificate. Students see this setting.

Quiz endpoints are implemented (Phase 4).

- **Student view:** settings, question count, and total points only. Questions are not included, because reading them before starting would defeat the timer; they are delivered with the attempt, without answers. A quiz is visible only while both it and its lesson are published.
- **Ownership:** a quiz belongs to its lesson's teacher, even when an admin creates it. Anything outside your scope is 404.
- **Questions:** `questions` in a PATCH replaces the whole ordered list; send a question's `id` to keep it. Multiple choice takes 2–6 different options and one `correctOptionId`. For true/false send only `correctOptionId` (`true` or `false`). Fill in the blank (`fill_blank`) takes `acceptedAnswers` instead: 1–10 different texts of up to 200 characters, any of which is correct. An `essay` takes neither.
- **Limits:** 30 seconds to 4 hours, 100 questions, 1–100 whole points per question, 1–20 attempts.
- **Conflicts (409):** `QUIZ_INCOMPLETE` (a published quiz needs a question), `LESSON_ARCHIVED`, `QUIZ_ARCHIVED`, `INVALID_QUIZ_STATUS`, `EDIT_CONFLICT`.

## Attempts

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/quizzes/:id/attempts` | Student | Start attempt |
| GET | `/attempts` | Student | List own attempts without questions; `quizId`, `status` (also `finished`), pagination |
| GET | `/attempts/:id` | Attempt owner | Resume/read active attempt |
| PUT | `/attempts/:id/answers` | Attempt owner | Save answer(s) |
| POST | `/attempts/:id/submit` | Attempt owner | Submit and finalize |
| GET | `/attempts/:id/result` | Attempt owner, quiz owner, or admin | Finished attempt with answer review |

The server sets `startedAt` and `expiresAt`. The client must not supply authoritative timer or score values.

- **Starting** copies the questions and settings into the attempt, so later quiz edits don't affect it. If one is already in progress it is returned (200 instead of 201) with the same deadline.
- **Limits:** one active attempt per quiz and student, and `maxAttempts` plus the student's extra attempts in total (409 `NO_ATTEMPTS_LEFT`). Expired attempts count.
- **Extra attempts:** the quiz's teacher or an admin reads and sets them at `/teacher/quizzes/:quizId/students/:studentId/attempts` (`GET`, and `PUT` with `extraAttempts` from 0 to 20, the total rather than an addition). 404 if the student never took the quiz. `GET /quizzes/:id` tells students their own `extraAttempts`.
- **Reading:** questions are included only while the attempt is in progress, without answers. `serverTime` lets the client work out the time left. Other students' attempts are 404.
- **Saving:** `{ answers: [{ questionId, selectedOptionId, clientSeq }] }`. For each question the highest `clientSeq` wins, so late or repeated requests can't undo a newer choice. For `fill_blank` and `essay`, send `text` (up to 200 and 5,000 characters, empty to clear it) instead of `selectedOptionId`. The response lists every stored answer. From the deadline on, saving returns 409 `ATTEMPT_CLOSED`.
- **Submitting** grades the saved answers and stores the result once; submitting again returns the same result. It is accepted until 2 seconds after the deadline; later the attempt is `expired`, graded the same way.
- **Result:** a finished attempt has `result` with points, percentage, and pass/fail, but not which answers were right. `/attempts/:id/result` adds `review`, with the chosen and correct option (for `fill_blank`: `text` and `acceptedAnswers`) and the explanation of every question. Students get `review: null` unless the quiz had `showAnswersAfterSubmit` on when they started. Before the attempt ends it returns 409 `ATTEMPT_IN_PROGRESS`.
- **Essays:** while written essays wait for a grade, `result.needsGrading` is `true`, `percentage` and `passed` are `null`, and `earnedPoints` is what was earned so far. In `review`, essays have `text`, `comment`, and `earnedPoints` (`null` until graded) and no `isCorrect`. When `review` is `null`, `essays` lists the student's essays the same way, without explanations.
- **Expiry:** overdue attempts are graded and become `expired` on the student's next attempt request, or within about a minute in the background.

## Reports

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/teacher/results` | Teacher/Admin | Finished attempts; `quizId`, `studentId`, `passed`, `needsGrading`, `q` (student name), pagination |
| POST | `/teacher/results/:id/grades` | Quiz owner/Admin | Grade the essays of a finished attempt |
| GET | `/teacher/quizzes/:id/summary` | Quiz owner/Admin | Participation, average, highest, and lowest score |
| GET | `/teacher/quizzes/:id/analytics` | Quiz owner/Admin | How each question was answered; `classId` |
| GET | `/teacher/classes/:id/analytics` | Class owner/Admin | Best scores by student and by quiz |

- Teachers see attempts on their own quizzes in any status, including archived ones; admins see all. Filters never widen this. Students are identified by name only.
- **Grading:** `{ grades: [{ questionId, points, comment }] }` with one grade for every essay that was answered, whole `points` from 0 to the question's points, and an optional `comment` of up to 2,000 characters. The server calculates the final result. A second request returns 409 `ALREADY_GRADED`.
- The summary averages every finished attempt except the `needsGradingCount` ones still waiting for a grade. `passedStudentCount` counts students who passed at least once.
- Quiz analytics use each student's first finished attempt. Averages are `null` while there is nothing to average. In class analytics, `attention` is `not_started`, `low_scores`, or `null` (P-48).
- Two endpoints planned earlier are covered by filters: a student's own results are `GET /attempts?status=finished`, and one student's results are `GET /teacher/results?studentId=`.

## Achievements

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/achievements` | Student | Own points, badges with progress, and classes with a leaderboard |
| GET | `/classes/:id/leaderboard` | Class owner/Admin/Enrolled student | Points of the students who chose to be shown |
| PATCH | `/users/me` | Any user | `showOnLeaderboards`: be shown or not |

- For students the leaderboard is 404 while `hasLeaderboard` is off. While they are not shown themselves, `isShown` is `false` and `entries` is empty; otherwise it holds the top 10 and themselves.
- Entries have `rank`, `name`, `points`, and `isMe`, without ids or email addresses.

## Question banks

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/question-banks` | Teacher/Admin | List own (admin: all) banks without questions; `q`, `status`, pagination |
| POST | `/question-banks` | Teacher/Admin | Create (`title`, `description`, `questions`) |
| GET | `/question-banks/:id` | Owner/Admin | Get with questions and answers |
| PATCH | `/question-banks/:id` | Owner/Admin | Update |
| DELETE | `/question-banks/:id` | Owner/Admin | Archive (soft delete) |
| POST | `/question-banks/:id/restore` | Owner/Admin | Restore |

Questions follow the rules of quizzes, with at most 300 per bank. Changing an archived bank returns 409 `QUESTION_BANK_ARCHIVED`. There is no endpoint to import or export: the website reads and writes the files (P-51).

## Certificates

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/certificates` | Student | List own certificates, newest first; pagination |
| GET | `/certificates/:id` | Attempt owner, quiz owner, or admin | One certificate; `id` is the attempt's id |

A certificate has `studentName`, `quizTitle`, `lessonTitle`, `teacherName`, `percentage`, and `earnedAt`. Certificates are read-only and follow from the graded result; attempts say `hasCertificate`. Without one, or outside your scope, the response is 404.

## Notifications

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/notifications` | Any user | List own notifications, newest first, with `unreadCount`; pagination |
| GET | `/notifications/unread-count` | Any user | Only `unreadCount` |
| POST | `/notifications/:id/read` | Recipient | Mark one as read |
| POST | `/notifications/read` | Any user | Mark all own as read |

- `type` tells what `targetId` is: a lesson (`lesson_published`), an attempt (`quiz_graded`, `certificate_earned`, `badge_earned`), or a quiz (`quiz_published`, `extra_attempts`, `grading_needed`). Clients must accept types they don't know.
- Both POST requests return the new `unreadCount` and can be repeated safely. Someone else's notification is 404.
- Notifications can't be created through the API, and are deleted 90 days after they were sent.

## API behavior

- Use `201 Created` for successful resource creation.
- Use `200 OK` for successful reads/updates/submissions.
- Use `204 No Content` where appropriate for deletion/archive.
- Use `400 Bad Request` for malformed input.
- Use `401 Unauthorized` for missing/invalid authentication.
- Use `403 Forbidden` for insufficient permissions.
- Use `404 Not Found` when a resource is unavailable or access should not reveal its existence.
- Use `409 Conflict` for conflicting state transitions.
- Use `422 Unprocessable Entity` for semantically invalid data if adopted consistently.
- Use `429 Too Many Requests` for rate limits.

## Attempt state rules

- Only an eligible student can start an attempt.
- Start operation should avoid accidental duplicate active attempts.
- Answer saving is allowed only while status is `in_progress` and server time is before `expiresAt`.
- Submit is idempotent: repeated submissions return the already-finalized result.
- Expired attempts are finalized using answers already stored on the server.
- A client-provided score, correctness flag, or deadline is ignored/rejected.
