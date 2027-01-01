# Security and Testing Plan

## 1. Authentication and authorization

- Hash passwords with bcrypt using an appropriate work factor.
- Prefer secure, HTTP-only, same-site cookies for browser authentication where deployment architecture permits.
- Configure CORS for known frontend origins only.
- Use short-lived access credentials and a deliberate refresh/session strategy.
- Protect every private endpoint.
- Check role and resource ownership in the backend service or authorization layer.
- Never trust role, user ID, score, or ownership supplied by the browser.

## 2. Content and input security

- Validate request bodies, query parameters, and route parameters.
- Sanitize rich-text lesson content with an allowlist.
- Prevent stored and reflected XSS.
- Limit request body and upload sizes.
- Validate uploaded file types and use a managed storage provider.
- Use rate limiting for authentication and sensitive endpoints.
- Avoid exposing stack traces, database errors, or secrets in API responses.
- Set secure HTTP headers.

## 3. Quiz integrity

- Keep correct answers on the server.
- Use server timestamps for start and expiry.
- Snapshot question and grading configuration at attempt creation.
- Recheck ownership and attempt status on each write.
- Make finalization atomic/idempotent.
- Reject answers after expiry.
- Grade only on the backend.
- Do not allow a student to read another student's attempt.
- Decide how interrupted attempts, browser closure, and network loss are handled.

## 4. Backend test cases

### Authentication
- Valid login succeeds.
- Invalid password fails.
- Inactive account cannot authenticate.
- Protected endpoint rejects unauthenticated requests.
- Student cannot access admin endpoints.

### Lessons and quizzes
- Teacher can create their own lesson.
- Teacher cannot edit another teacher's lesson.
- Student cannot access unpublished content.
- Invalid question definitions are rejected.
- Student quiz response does not include answer keys.

### Timed attempts
- Starting an attempt creates a server deadline.
- Refresh does not change `expiresAt`.
- Answer save works before expiry.
- Answer save fails after expiry.
- Expired attempt finalizes using saved answers.
- Repeated submit does not create a second result.
- Client cannot forge score or correctness.
- Quiz edits do not change an existing attempt snapshot.
- Stale answer-save requests do not overwrite newer answers.

### Results and reports
- Student sees only their own results.
- Teacher sees only results within authorized scope.
- Score and percentage calculations handle zero-point or invalid quizzes safely.
- Pagination and filters work correctly.

## 5. Frontend test cases

- Login validation and error display.
- Role-specific navigation.
- Lesson list and detail loading states.
- Quiz answer selection and navigation.
- Timer display follows server deadline.
- Active attempt is restored after reload.
- Submit confirmation and result display.
- Responsive layouts and keyboard accessibility.

### Browser tests

Playwright tests in `e2e/tests` run the production build against an in-memory database (`npm run test:e2e`). The quiz tests run at desktop and phone sizes.

- `sign-in.spec.js`: sign-in per role, errors, redirects, sign-out, temporary passwords.
- `teach.spec.js`: subject, lesson, and quiz from creation to a student finding them.
- `take-quiz.spec.js`: scoring, attempt limit, refresh, time running out, no answer keys in network traffic.
- `sleeping-server.spec.js`: the app opens while the server is stopped and continues when it starts. It runs its own server on port 5101.
- `backup.spec.js`: downloading a backup, and undoing changes with it through every step. It runs its own server on port 5102.
- `access.spec.js`: drafts, other teachers' lessons, and other students' attempts and results.

## 6. Manual QA scenarios

Browser tests cover scenarios 1, 3, 5, and 6 in Chromium.

1. Start a five-minute quiz and refresh after one minute. Confirm the remaining time is approximately four minutes, not five.
2. Open the same attempt in another tab. Confirm the application handles concurrent edits predictably.
3. Let the timer expire without clicking submit. Confirm the backend finalizes the attempt.
4. Disconnect the network briefly and reconnect. Confirm saved answers are restored and expired attempts cannot be extended.
5. Attempt to call another student's result endpoint. Confirm access is denied.
6. Inspect student quiz API responses and browser network traffic. Confirm correct answers are not present before submission.

## 7. Release checklist

- [x] Automated tests pass.
- [x] Production build succeeds.
- [ ] Environment variables are configured securely.
- [ ] CORS and HTTPS are configured.
- [ ] Database user has least-privilege access.
- [ ] Database backup and recovery plan exists.
- [x] Logs do not contain passwords, tokens, or answer keys.
- [ ] Core teacher and student journeys pass in production.
- [ ] Error monitoring and health checks are enabled.
