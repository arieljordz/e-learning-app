# CLAUDE.md — MERN E-Learning Platform

## Project mission

Build a secure, responsive, teacher-managed e-learning platform. Teachers create subjects, lessons/stories, quizzes, and questions. Students read lessons, take timed quizzes, and view automatically calculated results.

Read these documents before making significant changes:
- `README.md`
- `docs/SRS.md`
- `docs/ROADMAP.md`
- `docs/ARCHITECTURE.md`
- `docs/DATABASE_DESIGN.md`
- `docs/API_SPECIFICATION.md`
- `docs/SECURITY_AND_TESTING.md`

## Technology

- Frontend: React + Vite + JavaScript or TypeScript (confirm and use one consistently)
- Styling: Tailwind CSS
- State: Redux Toolkit only for genuinely shared client state; local component state for local UI
- Backend: Node.js + Express
- Database: MongoDB + Mongoose
- Authentication: JWT with secure cookie-based transport where practical; bcrypt password hashing
- Validation: Zod or Joi
- API docs: OpenAPI / Swagger
- Tests: Vitest/Jest, React Testing Library, Supertest

Do not add a new major dependency without explaining why and checking whether an existing dependency already solves the problem.

## Architecture principles

1. Use a modular monolith with clear feature boundaries.
2. Keep controllers thin. Put business rules in services.
3. Validate all incoming data at API boundaries.
4. Keep database access in models/repositories or feature data-access modules.
5. Use centralized error handling and consistent API response shapes.
6. Use environment variables for configuration. Provide `.env.example` files with placeholders only.
7. Never commit secrets, tokens, credentials, or production data.
8. Use pagination and filtering for collection endpoints.
9. Add indexes for common query paths and enforce uniqueness where required.
10. Use UTC timestamps in storage and convert to the user's locale in the UI.

## Suggested project structure

```text
client/
  src/
    app/
    components/
    features/
      auth/
      subjects/
      lessons/
      quizzes/
      attempts/
      results/
    layouts/
    pages/
    services/
    hooks/
    utils/
server/
  src/
    config/
    middleware/
    modules/
      auth/
      users/
      subjects/
      lessons/
      quizzes/
      attempts/
      reports/
    utils/
    app.js
    server.js
docs/
```

Each backend module should group its routes, controller, service, validation schema, and tests where practical.

## Core business rules

### Roles and ownership

- `admin`: manage users and platform-wide configuration.
- `teacher`: manage their own subjects/lessons/quizzes and view results for their learners or classes.
- `student`: access published/assigned learning materials and their own attempts/results.
- Enforce authorization on the server for every protected operation.
- A teacher must not edit or delete another teacher's resources unless an explicit admin permission allows it.
- Do not rely on hidden buttons or frontend route guards as security controls.

### Lessons

- A lesson has a title, description, content, subject, owner teacher, publication status, and timestamps.
- Only authorized teachers/admins can create or modify lesson content.
- Students can access only published lessons that are available to them.
- Sanitize rich text or render it using a safe allowlist. Never trust arbitrary HTML.

### Quizzes and questions

- MVP question types: `multiple_choice` and `true_false`.
- Validate that multiple-choice questions have valid options and exactly one correct answer for single-answer grading.
- Validate positive point values and a sensible quiz duration.
- Do not expose answer keys, correct-answer flags, or grading metadata in student-facing API responses.
- Randomization, question banks, essay grading, and advanced accommodations are later-phase features unless explicitly approved.

### Timed attempts

- Starting a quiz creates a server-side attempt with `startedAt`, `expiresAt`, `status`, and a snapshot of the quiz questions/configuration.
- The backend calculates the deadline. The frontend countdown is display-only.
- On every save/submit operation, verify the authenticated student owns the attempt and that it is still active.
- If the deadline has passed, finalize the attempt using the answers already saved on the server.
- Prevent duplicate finalization and conflicting submissions. Make submit operations idempotent.
- Refreshing the page must not reset the timer. Re-fetch attempt state and derive remaining time from the server deadline.
- Do not accept a client-provided score, correctness flag, `startedAt`, or `expiresAt` as authoritative.
- Define and document the late-submission boundary consistently. Use server time.
- Autosave answers safely; do not let an old request overwrite a newer answer.

### Scoring and results

- Grade objective questions on the server using the attempt's stored question snapshot.
- Calculate earned points and percentage on the server.
- Define behavior for unanswered questions, zero-point quizzes, rounding, and passing-score thresholds.
- Store a final immutable result snapshot.
- Do not recalculate historical results from a quiz that may have changed later.

## API conventions

- Prefix API routes with `/api/v1`.
- Use appropriate HTTP status codes.
- Validate path parameters, query parameters, and request bodies.
- Return a consistent error format without stack traces or sensitive internals.
- Protect endpoints with authentication and role/ownership authorization middleware.
- Document endpoints and response schemas in OpenAPI.

## Frontend conventions

- Build responsive layouts for desktop, tablet, and mobile.
- Separate teacher and student layouts/navigation.
- Show loading, empty, success, and error states.
- Use accessible labels, keyboard navigation, visible focus states, and semantic HTML.
- Never embed secrets or answer keys in frontend environment variables or bundles.
- Keep API calls in service modules rather than scattering fetch logic through components.
- Do not store sensitive authentication tokens in localStorage.

## Testing requirements

For each feature, add tests for normal behavior, validation failures, unauthorized access, and edge cases.

Critical test cases:
- Student cannot access unpublished or unauthorized lessons.
- Teacher cannot modify another teacher's lesson.
- Student cannot retrieve correct answers before submission.
- Refreshing an active attempt does not reset the deadline.
- Expired attempts cannot accept new answers.
- A quiz is finalized only once.
- Client cannot forge scores or correctness values.
- Editing a quiz does not change prior attempt results.
- Two answer-save requests arriving out of order do not silently overwrite newer data.
- Student cannot view another student's results.

## Development workflow

1. Inspect existing code before editing.
2. State the implementation plan briefly for multi-file or risky changes.
3. Implement the smallest coherent change.
4. Add or update tests.
5. Run relevant tests, linting, and build commands.
6. Report files changed, commands run, results, and any remaining risks.
7. Do not claim a test passed unless it was actually run successfully.

## Git and code quality

- Use descriptive names and small focused functions.
- Avoid duplicated business logic.
- Avoid premature abstraction and unnecessary microservices.
- Do not silently change API contracts or database behavior.
- Keep documentation synchronized with implemented behavior.
- Use migrations or explicit scripts for data-shape changes when needed.
- Never delete user data or reset a database without explicit approval.

## Definition of done

A feature is complete only when:
- Requirements and permissions are implemented.
- Validation and error handling are present.
- Relevant automated tests pass.
- UI states and accessibility are considered.
- API documentation is updated.
- No secrets or answer keys are exposed.
- The implementation is summarized accurately.
