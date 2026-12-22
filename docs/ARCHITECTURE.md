# System Architecture

## 1. Architecture style

Use a modular monolith. The frontend and backend are separate deployable applications, while backend business capabilities are organized into modules. Do not introduce microservices for the MVP.

## 2. High-level components

```text
[Browser: React + Vite]
       |
       | HTTPS / JSON
       v
[Express REST API: /api/v1]
       |
       +-- Authentication and authorization
       +-- Users
       +-- Subjects
       +-- Lessons
       +-- Quizzes
       +-- Attempts and scoring
       +-- Reports
       |
       v
[MongoDB Atlas]

Optional media upload:
[Browser] -> [Backend-signed upload] -> [Cloudinary/Object Storage]
```

## 3. Frontend organization

Use feature-oriented folders:
- `features/auth`
- `features/subjects`
- `features/lessons`
- `features/quizzes`
- `features/attempts`
- `features/results`

Separate teacher, student, and admin layouts. Keep API access in service modules. Use local component state for local UI and shared state only where justified.

## 4. Backend module responsibilities

- `auth`: credentials, token/session lifecycle, password changes.
- `users`: profiles and admin user management.
- `subjects`: subject CRUD and access rules.
- `lessons`: content CRUD, publication, student-safe reads.
- `quizzes`: quiz configuration, question management, publication.
- `attempts`: start attempt, save answers, submit, expire, retrieve.
- `reports`: authorized aggregates and result views.

Recommended request flow:

```text
Route -> Authentication -> Authorization -> Validation
      -> Controller -> Service -> Model/Database
      -> Response
```

## 5. Timed assessment lifecycle

```text
Student requests start
        |
        v
Backend checks quiz is published and accessible
        |
        v
Backend creates attempt with server timestamps
and a snapshot of quiz questions/configuration
        |
        v
Student answers; frontend periodically saves answers
        |
        +---- deadline reached ----> Backend finalizes attempt
        |
        +---- student submits -----> Backend finalizes attempt
                                         |
                                         v
                              Server grades snapshot
                                         |
                                         v
                              Immutable result stored
                                         |
                                         v
                              Student views result
```

The frontend countdown is a presentation feature only. The backend's stored `expiresAt` and server clock determine whether an attempt is active.

## 6. API response conventions

Success example:

```json
{
  "success": true,
  "data": {},
  "message": "Operation completed."
}
```

Error example:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the submitted fields.",
    "details": []
  }
}
```

Do not expose stack traces, database internals, or secrets to clients.

## 7. Deployment topology

- React frontend: Vercel.
- Express API: Render or Railway.
- Database: MongoDB Atlas.
- Media: Cloudinary or object storage.
- Secrets: deployment provider's environment-variable manager.
- Enforce HTTPS and configure CORS for the production frontend origin.
- The browser calls the API **same-origin** at `/api/v1`: the Vite dev server proxies it locally, and `client/vercel.json` rewrites it to the Render/Railway API in production. This keeps auth cookies first-party (`SameSite=Lax`). Vercel adds a shared `ORIGIN_SECRET`, so the API can trust the visitor address it reports and refuse direct access (T-21).
- Platform health checks: use `/api/v1/health/live` for restarts and `/api/v1/health` (503 when MongoDB is unreachable) for readiness and monitoring.

Setup, operation, and backups are described in [DEPLOYMENT.md](DEPLOYMENT.md).

## 8. Scalability considerations

- Add indexes for teacher ownership, publication status, subject, quiz, student, and attempt status.
- Paginate list and report endpoints.
- Use aggregation pipelines for reporting where appropriate.
- Keep quiz answer snapshots bounded and validate payload size.
- Add caching only after measuring a real bottleneck.
- Add a background job mechanism only when asynchronous workloads require it.
