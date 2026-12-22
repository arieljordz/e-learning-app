# Deployment and Operations

The website runs on Vercel, the API on Render, and the database on MongoDB Atlas. Browsers only talk to the Vercel address; Vercel passes `/api` requests to Render.

```text
Browser ──https──> Vercel (client/) ──/api, with ORIGIN_SECRET──> Render (server/) ──> Atlas
```

`ORIGIN_SECRET` proves that a request came through Vercel. The API then trusts the visitor address Vercel reports, which rate limits depend on, and refuses everyone else except health checks.

Never put a password, connection string, or secret in the repository. Enter them only in the dashboards named below.

## 1. Database (Atlas)

1. Create a **separate** database for production; don't reuse the development one. A new project with its own cluster is safest.
2. **Database Access:** create a user for the API with the role `readWrite` on the production database only. Use a generated password.
3. **Network Access:** allow the outbound IP addresses shown in the Render dashboard (service > Connect). If you create the service later, come back to this step. Avoid `0.0.0.0/0`; if you must use it, the password is the only protection.
4. Copy the connection string and add the database name, such as `/elearning` before the `?`.

Indexes are created when the API starts.

## 2. API (Render)

1. Choose the `region` in `render.yaml` closest to your Atlas cluster. It can't be changed later.
2. In Render: **New > Blueprint**, and select the repository. It reads `render.yaml`.
3. Enter the two values it asks for:
   - `MONGODB_URI`: from step 1.
   - `CORS_ORIGINS`: the website address, such as `https://my-school.vercel.app`, without a slash at the end. If you don't know it yet, enter your best guess and correct it after step 3.
4. When it is live, open `https://<your-api>.onrender.com/api/v1/health`. It should say the database is reachable.

The free plan sleeps after 15 minutes without traffic and takes about a minute to wake, so the first visitor may see an error and need to retry. Abandoned quizzes are graded once it wakes. For real classes, use a paid plan.

Railway also works: use the build and start commands and the variables from `render.yaml`.

## 3. Website (Vercel)

1. In `client/vercel.json`, replace `REPLACE-WITH-YOUR-API-HOST.onrender.com` with the API address. Commit and push.
2. In Vercel: **Add New > Project**, select the repository, and set **Root Directory** to `client`. Vercel detects Vite.
3. Add the environment variable `ORIGIN_SECRET` with the value Render generated (Render > service > Environment). Mark it as sensitive. Do not start its name with `VITE_`: that would publish it.
4. Deploy. If the address differs from `CORS_ORIGINS` in Render, correct it there.

Vercel preview deployments can't sign in, because their addresses are not in `CORS_ORIGINS`. That keeps unreviewed versions away from production data.

## 4. First admin

Run once on your computer. Your IP address must be allowed in Atlas while you do this. The variables apply only to that terminal window:

```powershell
$env:NODE_ENV = 'production'
$env:CORS_ORIGINS = 'https://my-school.vercel.app'
$env:MONGODB_URI = '<production connection string>'
$env:SEED_ADMIN_EMAIL = '<your email>'
$env:SEED_ADMIN_PASSWORD = '<a long password>'
npm run create-admin -w server
```

Close the window afterwards. Variables set this way take priority over `server/.env`.

## 5. Check the release

```bash
npm run smoke -w server -- https://my-school.vercel.app https://<your-api>.onrender.com
```

This checks loading, security headers, HTTPS, the database, sign-in protection, and that the API refuses direct access. It changes nothing. Then test by hand with one teacher and one student account:

1. The teacher publishes a lesson and a short quiz.
2. The student takes it, reloads halfway, and submits. The time left must not reset.
3. The teacher sees the result.
4. In Render's logs, `x-vercel-forwarded-for` shows your own address, not one shared by all visitors.

## Operating the site

### Updates

Pushing to `main` updates the website, and the API once GitHub's checks pass. The two can be out of step for a few minutes, so API changes must keep working with the previous website. A restart doesn't harm running quizzes: deadlines and saved answers are in the database, and the page retries failed saves.

To undo a release, use **Instant Rollback** in Vercel and **Rollback** in Render, then revert the commit.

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
| `ORIGIN_SECRET` | New value in Render and Vercel, then redeploy the website | The site can't reach the API until both match |
| Database password | New password in Atlas, then `MONGODB_URI` in Render | Short interruption |

If an account is compromised, an admin can deactivate it or reset its password under **Users**. Both sign it out everywhere.

### Limits

Limits are per 15 minutes. After reaching one, users see "Too many requests" until it resets.

| Setting | Production value | Applies to |
|---|---|---|
| `RATE_LIMIT_MAX` | 3000 | All requests from one address; quiz attempts get 20 times as many separately |
| `AUTH_RATE_LIMIT_MAX` | 10 | Failed sign-ins per account and address; 10 times as many per address in total |

Counters are kept in memory, so run a single API instance or add a shared store first.
