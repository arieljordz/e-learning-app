# Development Roadmap

## Delivery approach

Build a working MVP first, then add enhanced learning and LMS capabilities. Estimated duration is 26–35 working days for one developer, depending on design complexity, testing depth, and scope decisions. Estimates are planning guidance, not commitments.

## Phase 0 — Product discovery and planning (2–3 days)

**Goal:** Confirm scope and remove ambiguity before coding.

Tasks:
- [x] Confirm user roles: Admin, Teacher, Student.
- [x] Confirm whether students self-register or are created/invited by an admin.
- [x] Decide whether lessons are public to enrolled students or assigned to classes.
- [x] Decide whether a lesson can contain multiple quizzes.
- [x] Confirm quiz retake policy and attempt limits.
- [x] Confirm whether students see correct answers and explanations after submission.
- [x] Define lesson content format and media requirements.
- [ ] Create user journeys and low-fidelity wireframes. *(open: not yet produced)*
- [x] Agree on frontend language (JavaScript or TypeScript).
- [x] Finalize SRS and initial acceptance criteria. (see `DECISIONS.md`)

**Exit criteria:** Approved MVP scope, user flows, and core product decisions.

## Phase 1 — Architecture and project foundation (2–3 days)

**Goal:** Establish a maintainable application structure.

Tasks:
- [x] Create Git repository and branch strategy.
- [x] Scaffold React/Vite frontend.
- [x] Scaffold Express backend.
- [x] Configure MongoDB connection.
- [x] Add environment configuration and `.env.example`.
- [x] Add centralized error handling and request logging.
- [x] Configure linting and formatting.
- [x] Establish API versioning at `/api/v1`.
- [x] Add Swagger/OpenAPI setup.
- [x] Add health-check endpoint.
- [x] Configure initial CI checks if practical.

**Exit criteria:** Frontend and API run locally, connect to development database, and pass basic build checks.

## Phase 2 — Authentication and user management (3–4 days)

**Goal:** Secure access by role.

Tasks:
- [x] Implement user model and indexes.
- [x] Implement login/logout.
- [x] Hash passwords with bcrypt. (bcryptjs: same algorithm, no native build; see DECISIONS T-11)
- [x] Implement JWT authentication using secure cookie transport where practical.
- [x] Add authentication middleware.
- [x] Add role authorization middleware.
- [x] Add profile endpoints.
- [x] Add admin user management.
- [x] Add account activation/deactivation.
- [x] Test role boundaries and invalid credentials.

**Exit criteria:** Users can authenticate and every protected endpoint enforces role and ownership rules.

## Phase 3 — Subject and lesson management (4–5 days)

**Goal:** Let teachers create learning materials.

Tasks:
- [x] Implement subject CRUD.
- [x] Implement lesson model and indexes.
- [x] Implement teacher lesson CRUD.
- [x] Add safe rich-text editing and sanitization.
- [x] Add lesson preview.
- [x] Add draft/published/archived states.
- [x] Add student lesson listing and detail endpoints.
- [x] Add pagination, filtering, and search.
- [x] Test teacher ownership and student publication access.

**Exit criteria:** A teacher can create and publish a lesson; an authorized student can read it safely.

## Phase 4 — Quiz and question management (4–5 days)

**Goal:** Let teachers configure assessments.

Tasks:
- [x] Implement quiz model and question schema.
- [x] Support multiple-choice questions.
- [x] Support true/false questions.
- [x] Validate answer options and correct-answer configuration.
- [x] Configure duration and passing score.
- [x] Add quiz CRUD and preview.
- [x] Add publish/unpublish workflow.
- [x] Create student-safe quiz response DTOs that omit answer keys.
- [x] Test validation and permissions.

**Exit criteria:** Teachers can publish valid quizzes and students receive questions without answer keys.

Students currently see quiz details only; the questions themselves arrive with an attempt (decision P-24, built in Phase 5).

## Phase 5 — Student learning experience (3–4 days)

**Goal:** Deliver the student lesson-to-quiz journey.

Tasks:
- [x] Build student dashboard.
- [x] Build available/assigned lesson listing.
- [x] Build lesson reading page.
- [x] Build quiz instructions and confirmation screen.
- [x] Build question navigation and answer selection.
- [x] Show answered/unanswered state.
- [x] Build responsive layouts and accessibility states.
- [x] Handle loading, errors, and empty states.

**Exit criteria:** Students can find a lesson, read it, and enter an available quiz.

## Phase 6 — Timed quiz engine, autosave, and scoring (4–5 days)

**Goal:** Make assessments reliable and tamper-resistant.

Tasks:
- [x] Implement server-side attempt creation. (built in Phase 5)
- [x] Store `startedAt` and `expiresAt` on the server. (built in Phase 5)
- [x] Snapshot question text, choices, points, and grading configuration. (built in Phase 5)
- [x] Return only safe question data to the student. (built in Phase 5)
- [x] Implement answer saving with ownership and deadline checks.
- [x] Implement frontend countdown based on server deadline.
- [x] Restore active attempt after refresh.
- [x] Automatically finalize expired attempts.
- [x] Implement idempotent submission.
- [x] Grade answers on the backend.
- [x] Calculate earned points, percentage, and pass/fail.
- [x] Test expiry, duplicate submit, stale requests, and client tampering.

**Exit criteria:** The timer cannot be reset by refreshing; the backend controls expiry and scoring; attempts finalize once.

## Phase 7 — Results and reporting (3–4 days)

**Goal:** Make performance visible to students and teachers.

Tasks:
- [x] Build student result summary.
- [x] Build student attempt history.
- [x] Build teacher quiz results page.
- [x] Add filters and pagination.
- [x] Show average score and participation counts.
- [x] Add individual student result details.
- [x] Enforce result visibility by ownership and role.
- [x] Test cross-student and cross-teacher access restrictions.

**Exit criteria:** Students see their own results; teachers see only results they are authorized to access.

## Phase 8 — Quality assurance and deployment (3–5 days)

**Goal:** Prepare a stable first release.

Tasks:
- [x] Run unit and integration tests.
- [x] Run frontend build and lint.
- [x] Test responsive layouts on mobile, tablet, and desktop.
- [x] Test authentication and authorization edge cases.
- [x] Test quiz expiry and network interruptions.
- [x] Review security headers, rate limiting, and input sanitization.
- [x] Configure production environment variables.
- [x] Deploy API and frontend. (two Render services, live since 2026-12-22; see `DEPLOYMENT.md`)
- [ ] Move to one Render service for the website and the API. *(open: built and tested locally; not deployed yet)*
- [x] Verify production health checks, HTTPS, security headers, and per-visitor rate limits.
- [ ] Verify core user journeys on the live site with real accounts. *(open: tested only in a local production rehearsal)*
- [ ] Restrict production MongoDB access and set up backups. *(open: a manual procedure is documented)*
- [x] Document deployment and operational procedures.

**Exit criteria:** MVP acceptance criteria in `SRS.md` pass in the deployed environment. *(Not met until the open tasks above are done.)*

### Before real students use the site

Postponed by the owner on 2026-12-22, to start Version 2 first.

- [ ] Use a separate production database. Development and production currently share one, by choice of the owner.
- [ ] Deactivate unneeded test accounts and give the rest strong passwords.
- [ ] Decide how long student records are kept and how they are deleted.
- [ ] Move the API to a plan that doesn't sleep. The free plan takes about a minute to wake after 15 minutes without traffic.

## Post-MVP — Version 2

- [x] Fill-in-the-blank question type.
- [x] Essay questions with teacher grading.
- [x] Image and video learning materials. *(uploaded images and YouTube videos inside lessons)*
- [x] Class/section management and enrollment.
- [x] Lesson assignments. *(to classes; no due dates or assigning to single students)*
- [x] Question randomization. *(question and option order; drawing some of the questions was added in Version 3)*
- [x] Configurable retake limits. *(per quiz, plus extra attempts for one student)*
- [x] Certificates and notifications. *(printable certificates for passed quizzes; notifications inside the website only, no email or push)*

## Post-MVP — Version 3

- [x] Gamification, badges, and achievements. *(points and seven badges, from quiz results only)*
- [x] Leaderboards with privacy controls. *(per class, off by default; each student chooses to be shown)*
- [x] Advanced learning analytics. *(question analysis per quiz, progress per class)*
- [x] Reusable question banks. *(copies into quizzes, and random selection of questions per attempt)*
- [x] Import/export questions. *(CSV files, in the quiz and question bank editors; the command-line import of whole subjects remains)*
- [ ] Parent/guardian dashboard.
- [ ] Offline learning support.
- [ ] Native mobile application.

## Definition of done for every phase

- Requirements and acceptance criteria are met.
- Authorization and validation are implemented.
- Relevant automated tests pass.
- Error, loading, and empty states are handled.
- Documentation is updated.
- No secrets or answer keys are exposed.
- Changes are reviewed and committed.
