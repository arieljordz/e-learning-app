# System Architecture

## 1. Architecture style

Use a modular monolith. The frontend and backend are separate workspaces deployed as one service, while backend business capabilities are organized into modules. Do not introduce microservices for the MVP.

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
       +-- Classes
       +-- Subjects
       +-- Lessons
       +-- Quizzes
       +-- Attempts and scoring
       +-- Reports
       |
       v
[MongoDB Atlas]

Lesson images (P-43):
[Browser] -> [Backend signs the upload] -> [Browser] -> [Cloudinary]
```

## 3. Frontend organization

Use feature-oriented folders:
- `features/auth`
- `features/classes`
- `features/subjects`
- `features/lessons`
- `features/quizzes`
- `features/attempts`
- `features/results`

Separate teacher, student, and admin layouts. Keep API access in service modules. Use local component state for local UI and shared state only where justified.

### Layout and styles

- Navigation (`client/src/layouts/navigation.js`): a bottom bar below 768px (items that don't fit go under "More"), a slim rail from 768px, and a sidebar from 1024px. A running quiz hides it with `useFocusedLayout`.
- Colors, the font, and lesson cover colors are design tokens in `client/src/index.css`. Use the names (`bg-surface`, `text-ink-900`, `bg-danger-50`), not raw colors: the dark theme redefines them in the same file. Behind white text use `bg-fill`, `bg-fill-strong`, `bg-fill-danger`, or `bg-inverse`, which stay dark in both themes.
- The appearance (light, dark, or same as the device) is handled in `client/src/features/appearance` and kept in `localStorage` on that device. `client/public/theme.js` sets it before the page is drawn; it is a separate file because the content security policy blocks inline scripts.
- Management lists use `DataList` (a table, or cards on phones) and `FilterBar` (filters behind a button on phones). Less common row actions go in `Menu`.
- Success messages are a `Toast`; errors are an `Alert` that stays on the page.
- Every page must work from 320px wide without sideways scrolling. Buttons and fields are at least 44px high with 16px text.

### Installable app (PWA)

- `client/public/manifest.webmanifest` and `client/public/icons` let browsers install the site as an app. The PNG icons are drawn from `icon.svg`; the maskable and Apple icons use the same drawing without rounded corners.
- `client/public/sw.js` is the service worker, registered in production builds only. It stores the built files and opens the app from them, so a returning visitor sees it at once even while the server sleeps. It never handles API requests: responses are personal. `offline.html` is a fallback for when the stored app is gone.
- `client/src/features/install` has the **Install app** button. Chrome and Edge announce that the site can be installed with an event, which the button uses to open the browser's dialog; on iPhones and iPads, which have no such event, it shows the steps. It is hidden in other browsers and in the installed app.
- `client/serviceWorkerBuild.js` adds the list of built files and a version (a hash of their content) to `sw.js` in each build. After a release, visitors get the stored version until they choose Reload in the "A new version is ready" message or close every tab. API changes must therefore keep working with the previous website for a while.

### Waiting for a sleeping server

`client/src/services/serverWakeUp.js` wraps the Axios adapter. It watches GET requests from the moment the app opens until it has asked for nothing more for 5 seconds. A watched request may take 2 minutes, and is sent again after 1, 2, 4, then every 8 seconds, up to 12 times, when the network fails, the answer is 502, 503, or 504, or the answer isn't JSON. The page keeps showing that it is loading until then. Other methods are never repeated, and later requests fail as usual. `AppNotices` shows one message for all of them, above every page.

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

- One Render web service: Express answers `/api` and serves the built React frontend (`client/dist`). Without a build it runs as an API only.
- Database: MongoDB Atlas.
- Media: Cloudinary or object storage.
- Secrets: deployment provider's environment-variable manager.
- Enforce HTTPS and configure CORS for the service's own origin.
- The browser calls the API **same-origin** at `/api/v1`: the Vite dev server proxies it locally, and in production one server does both. This keeps auth cookies first-party (`SameSite=Lax`). The API reads the visitor address from the header named in `CLIENT_IP_HEADER` (T-21).
- Platform health checks: use `/api/v1/health/live` for restarts and `/api/v1/health` (503 when MongoDB is unreachable) for readiness and monitoring.

Setup, operation, and backups are described in [DEPLOYMENT.md](DEPLOYMENT.md).

## 8. Scalability considerations

- Add indexes for teacher ownership, publication status, subject, quiz, student, and attempt status.
- Paginate list and report endpoints.
- Use aggregation pipelines for reporting where appropriate.
- Keep quiz answer snapshots bounded and validate payload size.
- Add caching only after measuring a real bottleneck.
- Add a background job mechanism only when asynchronous workloads require it.
