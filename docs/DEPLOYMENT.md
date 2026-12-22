# Deployment and Operations

The app runs as two Render services, with the database on MongoDB Atlas. Browsers only talk to the website address; a rewrite rule there passes `/api` requests to the API. This keeps sign-in cookies on one address.

```text
Browser ──https──> e-learning-app (static site) ──/api──> e-learning-backend (API) ──> Atlas
```

| Service | Address |
|---|---|
| Website | https://e-learning-app-4rc8.onrender.com |
| API | https://e-learning-backend-fidh.onrender.com |

`render.yaml` lists the settings of both. Never put a password, connection string, or secret in the repository. Enter them only in the Render and Atlas dashboards.

## 1. Database (Atlas)

1. Use a separate database for production. Otherwise everything done in development, including mistakes, changes real records. The name is the part of the connection string between `.mongodb.net/` and the `?`.
2. **Database Access:** create a user for the API with the role `readWrite` on that database only, and a generated password.
3. **Network Access:** allow the outbound IP addresses shown in Render (the API service > Connect). Avoid `0.0.0.0/0`; if you must use it, the password is the only protection.

Indexes are created when the API starts.

## 2. API (`e-learning-backend`)

A Render **Web Service**. Set the health check path to `/api/v1/health/live`, and these variables under **Environment**:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` |
| `TRUST_PROXY` | `1` |
| `CLIENT_IP_HEADER` | `cf-connecting-ip` |
| `RATE_LIMIT_MAX` | `3000` |
| `CORS_ORIGINS` | The website address, without a slash at the end |
| `JWT_ACCESS_SECRET` | A random value of at least 32 characters, different from development |
| `MONGODB_URI` | The connection string from step 1 |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional, for lesson images. See below |
| `STORAGE_PROVIDER` | Optional. `cloudinary` (default) or `none`, which turns image uploads off. If you set `cloudinary`, the API starts only with the three values above |
| `CLOUDINARY_FOLDER` | Optional. Cloudinary folder for new images, `lessons` by default. Changing it doesn't affect images already uploaded |

`CLIENT_IP_HEADER` gives every visitor address its own request limit. Without it, visitors share the address of a Render proxy. It is safe on Render because Cloudflare sits in front of both services, sets this header itself, and refuses requests that try to forge it (tested 2026-12-22). On another host, check this again before setting it.

Don't upload a development `.env`: it switches off secure cookies. Keep the production values in `server/.env.production`, which Git ignores, and paste that file with **Add from .env**.

### Lesson images (Cloudinary)

Without this, everything works except uploading images.

1. Create a Cloudinary account and open **API Keys** in its settings. It shows the cloud name, API key, and API secret.
2. Add all three to the API service in one save. With only one or two of them the API refuses to start.
3. Update the website's `Content-Security-Policy` header (section 3), or browsers block the images.
4. As a teacher, add an image to a draft lesson.

The secret stays on the API; never put it in a `VITE_` variable. Images removed from lessons stay in Cloudinary, in the `CLOUDINARY_FOLDER` folder, until you delete them there.

The free plan sleeps after 15 minutes without traffic and takes about a minute to wake, so the first visitor may see an error and need to retry. Abandoned quizzes are graded once it wakes. For real classes, use a paid plan.

## 3. Website (`e-learning-app`)

A Render **Static Site** that publishes the client's `dist` folder.

**Redirects/Rewrites**, in this order. The first match wins, so with `/*` on top no data loads:

| Source | Destination | Action |
|---|---|---|
| `/api/*` | `https://e-learning-backend-fidh.onrender.com/api/*` | Rewrite |
| `/*` | `/index.html` | Rewrite |

**Headers:** add the two listed in `render.yaml` for the path `/*`. The `Content-Security-Policy` lists every other site the pages may load from: Cloudinary for lesson images and YouTube's player for videos. When it changes in `render.yaml`, change it here by hand too.


After changing rules, wait about 5 minutes: Render keeps old answers for a while.

### Install as an app

Needs the HTTPS address (or `localhost` with a production build).

- **Chrome or Edge on a computer:** the install icon in the address bar.
- **Android (Chrome):** menu > **Add to Home screen** > **Install**.
- **iPhone or iPad (Safari):** Share > **Add to Home Screen**.

## 4. First admin

Only for a new, empty database. Run once on your computer. Your IP address must be allowed in Atlas while you do this. The variables apply only to that terminal window:

```powershell
$env:NODE_ENV = 'production'
$env:CORS_ORIGINS = 'https://e-learning-app-4rc8.onrender.com'
$env:MONGODB_URI = '<production connection string>'
$env:SEED_ADMIN_EMAIL = '<your email>'
$env:SEED_ADMIN_PASSWORD = '<a long password>'
npm run create-admin -w server
```

Close the window afterwards. Variables set this way take priority over `server/.env`.

## 5. Check the release

```bash
npm run smoke -w server -- https://e-learning-app-4rc8.onrender.com
```

This checks loading, security headers, HTTPS, the database, and sign-in protection. It changes nothing. Then test by hand with one teacher and one student account:

1. The teacher publishes a lesson and a short quiz.
2. The student takes it, reloads halfway, and submits. The time left must not reset.
3. The teacher sees the result.

## Operating the site

### Updates

Pushing to `main` updates both services. They can be out of step for a few minutes, so API changes must keep working with the previous website. A restart doesn't harm running quizzes: deadlines and saved answers are in the database, and the page retries failed saves.

To undo a release, use **Rollback** on the affected service in Render, then revert the commit.

### Monitoring

- Point an uptime monitor at `https://<site>/api/v1/health`. It returns 503 when the database is unreachable.
- Render restarts the API by itself using `/api/v1/health/live`.
- Errors are in Render's logs with `"level":50` or higher. Every response has an `X-Request-Id` header that matches the log entry. Passwords, cookies, and secrets are not logged.

### Backups

Check what your Atlas plan includes; the free tier has no automatic backups. Without them, make a copy at least weekly, and before every release that changes stored data:

```bash
mongodump --uri "<connection string>" --archive=elearning-2026-12-22.gz --gzip
```

The file contains personal data and password hashes: store it encrypted and delete old copies. Test a restore into an **empty** database, never into production:

```bash
mongorestore --uri "<test database connection string>" --archive=elearning-2026-12-22.gz --gzip
```

### Changing secrets

| Secret | How | Effect |
|---|---|---|
| `JWT_ACCESS_SECRET` | New random value in Render | Everyone's session is renewed automatically |
| Database password | New password in Atlas, then `MONGODB_URI` in Render | Short interruption |

If an account is compromised, an admin can deactivate it or reset its password under **Users**. Both sign it out everywhere.

### Limits

Limits are per 15 minutes. After reaching one, users see "Too many requests" until it resets.

| Setting | Production value | Applies to |
|---|---|---|
| `RATE_LIMIT_MAX` | 3000 | All requests from one address; quiz attempts get 20 times as many separately |
| `AUTH_RATE_LIMIT_MAX` | 10 | Failed sign-ins per account and address; 10 times as many per address in total |

Counters are kept in memory, so run a single API instance or add a shared store first.
