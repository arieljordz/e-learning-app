# Deployment and Operations

The app runs as one Render web service, with the database on MongoDB Atlas. The server answers `/api` requests and serves the built website for every other address.

```text
Browser ──https──> Render web service (website + /api) ──> Atlas
```

The live site is https://e-learning-app-8f7n.onrender.com. Below, `<site>` stands for the service's address without `https://`.

`render.yaml` lists the settings. Never put a password, connection string, or secret in the repository. Enter them only in the Render and Atlas dashboards.

## 1. Database (Atlas)

1. Use a separate database for production. Otherwise everything done in development, including mistakes, changes real records. The name is the part of the connection string between `.mongodb.net/` and the `?`.
2. **Database Access:** create a user for the API with the role `readWrite` on that database only, and a generated password.
3. **Network Access:** allow the outbound IP addresses shown in Render (the service > Connect). Avoid `0.0.0.0/0`; if you must use it, the password is the only protection.

Indexes are created when the server starts.

## 2. Render service

A Render **Web Service** connected to this repository:

| Setting | Value |
|---|---|
| Language | Node |
| Branch | `main` |
| Root Directory | Leave empty |
| Build Command | `npm ci --include=dev --ignore-scripts && npm run build -w client` |
| Start Command | `node server/src/server.js` |
| Health Check Path | `/api/v1/health/live` |
| Auto-Deploy | After CI Checks Pass |

- `--include=dev` is needed because `NODE_ENV=production` makes npm skip the tools that build the website.
- `--ignore-scripts` skips the download of a test database. No package here needs its install script.
- Without a website build the server still starts, as an API only. The log says which: `Serving the website and the API` or `Serving the API only`.

Set these variables under **Environment**:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` |
| `TRUST_PROXY` | `1` |
| `CLIENT_IP_HEADER` | `cf-connecting-ip` |
| `RATE_LIMIT_MAX` | `3000` |
| `CORS_ORIGINS` | This service's own address, `https://<site>`, without a slash at the end. If it is wrong, pages load but nobody can sign in |
| `JWT_ACCESS_SECRET` | A random value of at least 32 characters, different from development |
| `MONGODB_URI` | The connection string from step 1 |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional, for lesson images. See below |
| `STORAGE_PROVIDER` | Optional. `cloudinary` (default) or `none`, which turns image uploads off. If you set `cloudinary`, the server starts only with the three values above |
| `CLOUDINARY_FOLDER` | Optional. Cloudinary folder for new images, `lessons` by default. Changing it doesn't affect images already uploaded |

Don't set `PORT`: Render does. `VITE_API_BASE_URL` isn't needed: the website calls `/api/v1` on its own address.

`CLIENT_IP_HEADER` gives every visitor address its own request limit. Without it, visitors share the address of a Render proxy. It is safe on Render because Cloudflare sits in front of every service, sets this header itself, and refuses requests that try to forge it (tested 2026-12-29). On another host, check this again before setting it.

Don't upload a development `.env`: it switches off secure cookies. Keep the production values in `server/.env.production`, which Git ignores, and paste that file with **Add from .env**. For a service with a new address, change `CORS_ORIGINS` first.

### Lesson images (Cloudinary)

Without this, everything works except uploading images.

1. Create a Cloudinary account and open **API Keys** in its settings. It shows the cloud name, API key, and API secret.
2. Add all three to the service in one save. With only one or two of them the server refuses to start.
3. As a teacher, add an image to a draft lesson.

The secret stays on the server; never put it in a `VITE_` variable. Images removed from lessons stay in Cloudinary, in the `CLOUDINARY_FOLDER` folder, until you delete them there.

The free plan sleeps after 15 minutes without traffic and takes about a minute to wake, so the first visitor waits. Someone who has visited before sees the app at once, with a message that the server is waking up; on a first visit from a browser, Render's own loading screen shows instead. Abandoned quizzes are graded once it wakes. For real classes, use a paid plan.

### Website files

`server/src/middleware/website.js` serves `client/dist` and sets its headers:

- Files in `/assets` have a content hash in their name and are cached for a year. Everything else is rechecked on every visit.
- The service worker (`sw.js`) keeps a copy of all of them in the browser. After a release, returning visitors see the previous version until they choose Reload in the message at the top. `sw.js` itself must stay `no-cache`, or they would miss new versions.
- Page addresses return the website, so refreshing works. Unknown API addresses and missing files return 404.
- The `Content-Security-Policy` lists every other site the pages may load from: Cloudinary for lesson images and YouTube's player for videos. Add new ones there.

### Install as an app

Needs the HTTPS address (or `localhost` with a production build).

Use **Install app** on the home page, the sign-in page, or in the menu (on phones: under **More**, or on the **Profile** page for students). On iPhones and iPads it shows the steps. Without the button:

- **Chrome or Edge on a computer:** the install icon in the address bar.
- **Android (Chrome):** menu > **Add to Home screen** > **Install**.
- **iPhone or iPad (Safari):** Share > **Add to Home Screen**.

## 3. First admin

Only for a new, empty database. Run once on your computer. Your IP address must be allowed in Atlas while you do this. The variables apply only to that terminal window:

```powershell
$env:NODE_ENV = 'production'
$env:CORS_ORIGINS = 'https://<site>'
$env:MONGODB_URI = '<production connection string>'
$env:SEED_ADMIN_EMAIL = '<your email>'
$env:SEED_ADMIN_PASSWORD = '<a long password>'
npm run create-admin -w server
```

Close the window afterwards. Variables set this way take priority over `server/.env`.

## 4. Check the release

```bash
npm run smoke -w server -- https://<site>
```

This checks loading, security headers, HTTPS, the database, and sign-in protection. It changes nothing. Then test by hand with one teacher and one student account:

1. The teacher publishes a lesson and a short quiz.
2. The student takes it, reloads halfway, and submits. The time left must not reset.
3. The teacher sees the result.

## Operating the site

### Updates

Pushing to `main` updates the website and the API together, after the GitHub checks pass. Pages opened before a release keep running the previous website until they are reloaded, so API changes must keep working with it. A restart doesn't harm running quizzes: deadlines and saved answers are in the database, and the page retries failed saves.

To undo a release, use **Rollback** on the service in Render, then revert the commit.

### Monitoring

- Point an uptime monitor at `https://<site>/api/v1/health`. It returns 503 when the database is unreachable.
- Render restarts the server by itself using `/api/v1/health/live`.
- Errors are in Render's logs with `"level":50` or higher. Every response has an `X-Request-Id` header that matches the log entry. Passwords, cookies, and secrets are not logged.

### Backups

Check what your Atlas plan includes; the free tier has no automatic backups. Make a copy at least weekly, and before every release that changes stored data, in one of two ways:

| | **Backup** page in the app | `npm run backup -w server` |
|---|---|---|
| Teachers, students, and all content and results | Yes | Yes |
| Admin accounts and activity log | No | Yes |
| Restore with | The same page, which replaces all data | `npm run restore`, into an empty database |

Neither includes sign-in sessions, lesson images (only their Cloudinary links), or the settings in Render. Keep a separate copy of the settings.

The files contain personal data, password hashes, and answer keys. Store them encrypted and delete old copies. Check a file now and then by choosing it on the **Backup** page and then cancelling.

**What a restore does.** It checks the file again, loads it into temporary collections (`__restore_…`) beside the real ones, marks the restore as ready in the `maintenance` collection, and then swaps them in. Before the mark, any failure changes nothing. After it, the restore is always finished, by the next start of the server if need be. Meanwhile every change is refused. Then everyone but the admins is signed out, and open pages show a **Reload** button at their next request. Attempts that were running in the backup are closed and graded with their saved answers.

**Limits**

- Uploads: 50 MB, 500 MB unzipped, 16 MB per record. The proxy in front of Render refuses more than 100 MB. The command accepts 10 GB unzipped.
- The database needs room for two copies of the data during a restore. An Atlas free cluster has 0.5 GB in total.
- A backup comes from one database snapshot, which MongoDB keeps for about 5 minutes. If downloading takes longer, it breaks off; use the command instead. A MongoDB without a replica set has no snapshots, so there changes are paused instead.
- An uploaded file is kept on the server's disk for at most 30 minutes, and is lost when the server restarts. Then choose it again.

**After losing everything:** create a new database name, run `npm run restore -w server -- <file> <new database>`, set `MONGODB_URI` in Render to it, and deploy.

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

Counters are kept in memory, so run a single instance or add a shared store first.
