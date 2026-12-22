/**
 * Check a deployed site from the outside. Signs in to nothing and changes nothing.
 *
 *   npm run smoke -w server -- https://my-site.vercel.app https://my-api.onrender.com
 *
 * The second address is optional; it checks that the API refuses direct access.
 */
const [site, api] = process.argv.slice(2).map((url) => url.replace(/\/+$/, ''));
if (!site) {
  console.error('Usage: npm run smoke -w server -- <site address> [API address]');
  process.exit(1);
}

let failed = 0;

async function check(name, run) {
  try {
    const problem = await run();
    if (!problem) return console.log(`ok    ${name}`);
    console.log(`FAIL  ${name}: ${problem}`);
  } catch (error) {
    console.log(`FAIL  ${name}: ${error.cause?.code ?? error.message}`);
  }
  failed += 1;
  return undefined;
}

// Free hosting plans may need about a minute to wake up.
const get = (url, options) =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(90_000), ...options });
const expectStatus = (res, status) => res.status !== status && `status ${res.status}`;
const isPage = async (res) =>
  expectStatus(res, 200) || (!(await res.text()).includes('id="root"') && 'not the app page');
const errorCode = async (res) => (await res.json().catch(() => null))?.error?.code;

await check('website loads', async () => isPage(await get(site)));
await check('links to inner pages work', async () => isPage(await get(`${site}/student/lessons`)));
await check('missing files are not replaced by the app page', async () =>
  expectStatus(await get(`${site}/assets/missing.js`), 404),
);
await check('website sends security headers', async () => {
  const { headers } = await get(site);
  const missing = [
    'content-security-policy',
    'x-content-type-options',
    'referrer-policy',
    'strict-transport-security',
  ].filter((name) => !headers.has(name));
  return missing.length > 0 && `missing ${missing.join(', ')}`;
});
if (site.startsWith('https://')) {
  await check('http redirects to https', async () => {
    const res = await get(site.replace('https://', 'http://'));
    return !res.headers.get('location')?.startsWith('https://') && `status ${res.status}`;
  });
}

await check('API and database are healthy', async () => {
  const res = await get(`${site}/api/v1/health`);
  const body = await res.json().catch(() => null);
  if (!body) return `status ${res.status}, no API answer`;
  return body.data?.database?.reachable !== true && 'the API cannot reach the database';
});
await check('private data needs sign-in and is not cached', async () => {
  const res = await get(`${site}/api/v1/lessons`);
  return (
    expectStatus(res, 401) ||
    (!res.headers.get('cache-control')?.includes('no-store') && 'missing no-store')
  );
});

/** An empty sign-in: refused as invalid (400) once the origin is accepted. */
const signIn = (origin) =>
  get(`${site}/api/v1/auth/login`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: '{}',
  });
await check('sign-in works from this address (CORS_ORIGINS)', async () => {
  const res = await signIn(new URL(site).origin);
  return res.status !== 400 && `status ${res.status} ${await errorCode(res)}`;
});
await check('sign-in from other websites is refused', async () => {
  const res = await signIn('https://other-site.example');
  return (await errorCode(res)) !== 'CORS_REJECTED' && `status ${res.status}`;
});

if (api) {
  await check('API refuses direct access', async () => {
    const res = await get(`${api}/api/v1/lessons`);
    return (await errorCode(res)) !== 'DIRECT_ACCESS_REFUSED' && `status ${res.status}`;
  });
}

console.log(failed === 0 ? '\nAll checks passed.' : `\n${failed} checks failed.`);
process.exitCode = failed === 0 ? 0 : 1;
