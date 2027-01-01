import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { env } from '../../config/env.js';
import {
  dumpData,
  rewriteBackup,
  seedSchool,
  temporaryCollections,
} from '../../test/backupHelpers.js';
import {
  TEST_PASSWORD,
  createTestUser,
  parseSetCookies,
  signInAs,
  useTestDatabase,
} from '../../test/helpers.js';
import { Attempt } from '../attempts/attempt.model.js';
import { sweepOverdue } from '../attempts/finalize.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { Session } from '../auth/session.model.js';
import { Class } from '../classes/class.model.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';
import { User } from '../users/user.model.js';
import { WEB_LIMITS } from './backupFormat.js';
import { acquireLock, markReady, readLock, releaseLock } from './maintenance.js';
import { findKeptAccounts } from './restoreRecords.js';
import { loadStaging, recoverRestore, runRestore, swapCollections } from './restore.service.js';

useTestDatabase();
const app = createApp();
const API = '/api/v1/backup';

const collectBytes = (res, done) => {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
  res.on('error', done);
  res.on('aborted', () => done(new Error('aborted')));
};

const download = (agent, body = {}) =>
  agent
    .post(`${API}/download`)
    .send({ password: TEST_PASSWORD, ...body })
    .buffer(true)
    .parse(collectBytes);

async function downloadFile(agent, body) {
  const res = await download(agent, body);
  expect(res.status).toBe(200);
  return res.body;
}

async function poll(agent, url, key, isBusy) {
  for (;;) {
    const res = await agent.get(url);
    expect(res.status).toBe(200);
    if (!isBusy(res.body.data[key])) return res.body.data[key];
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

async function upload(agent, file) {
  const res = await agent.post(`${API}/uploads`).set('Content-Type', 'application/gzip').send(file);
  expect(res.status).toBe(202);
  const { id } = res.body.data.upload;
  return poll(agent, `${API}/uploads/${id}`, 'upload', ({ state }) => state === 'checking');
}

const startRestore = (agent, uploadId, body = {}) =>
  agent
    .post(`${API}/restores`)
    .send({ uploadId, password: TEST_PASSWORD, confirmation: 'RESTORE', ...body });

const waitForRestore = (agent, id) =>
  poll(
    agent,
    `${API}/restores/${id}`,
    'restore',
    ({ state }) => state !== 'done' && state !== 'failed',
  );

/** Every step an admin takes on the page. */
async function restore(agent, file) {
  const checked = await upload(agent, file);
  expect(checked).toMatchObject({ state: 'valid', error: null });
  await downloadFile(agent, { uploadId: checked.id });
  const res = await startRestore(agent, checked.id);
  expect(res.status).toBe(202);
  return waitForRestore(agent, res.body.data.restore.id);
}

const login = (email, password = TEST_PASSWORD) =>
  request(app).post('/api/v1/auth/login').send({ email, password });

let admin;
let agent;
let school;

beforeEach(async () => {
  ({ user: admin, agent } = await signInAs(app, { role: 'admin', email: 'ada@school.test' }));
  school = await seedSchool(admin);
});

describe('downloading', () => {
  it('has the header and every record, but no admin, session, or activity', async () => {
    const res = await download(agent);
    expect(res.headers['content-type']).toBe('application/gzip');
    const text = gunzipSync(res.body).toString();
    const [header, ...records] = text.trimEnd().split('\n').map(JSON.parse);

    expect(header).toMatchObject({
      app: 'e-learning-app',
      version: 1,
      full: false,
      admins: [admin.id],
    });
    expect(Date.now() - new Date(header.createdAt)).toBeLessThan(60_000);
    expect(new Set(records.map(([name]) => name))).toEqual(
      new Set([
        'users',
        'subjects',
        'classes',
        'lessons',
        'quizzes',
        'questionBanks',
        'quizAttempts',
        'attemptAllowances',
        'notifications',
      ]),
    );
    expect(text).not.toContain('ada@school.test');
    const { passwordHash } = await User.findById(admin._id).select('+passwordHash');
    expect(text).not.toContain(passwordHash);
  });

  it('breaks off instead of looking complete when it fails halfway', async () => {
    // Every quote takes two characters in the file, so this line is over the limit.
    await Lesson.collection.insertOne({ content: '"'.repeat(9 * 1024 * 1024) });
    await expect(download(agent)).rejects.toThrow(/aborted|hang up|ECONNRESET/);
    const downloads = { action: 'backup.downloaded', actorId: admin._id };
    expect(await AuditLog.countDocuments(downloads)).toBe(0);
    expect(await readLock()).toBeNull();
  });
});

describe('restoring', () => {
  it('brings everything back exactly as it was, and people can use it', async () => {
    const { running, teacher, student, lesson } = school;
    const before = await dumpData({ omit: [running._id] });
    const file = await downloadFile(agent);

    // Change, delete, and add data. A new admin since then must survive.
    await User.updateOne({ _id: teacher._id }, { firstName: 'Changed', passwordHash: 'gone' });
    await User.deleteOne({ _id: student._id });
    const added = await createTestUser({ email: 'new@school.test' });
    await Quiz.deleteMany({});
    await Lesson.updateMany({}, { title: 'Overwritten' });
    await Subject.create({ name: 'New subject', createdBy: teacher._id });
    await Class.deleteMany({});

    expect(await restore(agent, file)).toMatchObject({ state: 'done', error: null });

    expect(await dumpData({ omit: [running._id] })).toEqual(before);
    expect(await User.exists({ _id: added._id })).toBeNull();
    expect(await temporaryCollections()).toEqual([]);
    expect(await readLock()).toBeNull();

    const signedIn = request.agent(app);
    const res = await signedIn
      .post('/api/v1/auth/login')
      .send({ email: 'sam@school.test', password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    expect((await signedIn.get(`/api/v1/lessons/${lesson._id}`)).status).toBe(200);
    expect((await login('tess@school.test')).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: 'backup.restored' })).toBe(1);
  });

  it('closes attempts that were in progress, graded with the saved answers', async () => {
    const { running } = school;
    await restore(agent, await downloadFile(agent));
    const attempt = await Attempt.findById(running._id).lean();
    expect(attempt).toMatchObject({
      status: 'expired',
      submittedAt: null,
      result: { earnedPoints: 2, totalPoints: 3, percentage: 66.67, passed: true },
    });
    expect(await Attempt.countDocuments({ status: 'in_progress' })).toBe(0);
  });

  it('signs out everyone else, and leaves the admin signed in and unchanged', async () => {
    const teacherAgent = request.agent(app);
    const signIn = await teacherAgent
      .post('/api/v1/auth/login')
      .send({ email: 'tess@school.test', password: TEST_PASSWORD });
    const cookies = parseSetCookies(signIn);
    const file = await downloadFile(agent);

    // Changed after the backup, so an old copy would show.
    await agent.patch('/api/v1/users/me').send({ firstName: 'Renamed' });
    const raw = () => User.collection.findOne({ _id: admin._id });
    const before = await raw();
    await restore(agent, file);

    expect(await raw()).toEqual(before);
    expect((await agent.get('/api/v1/auth/me')).status).toBe(200);
    expect((await login('ada@school.test')).status).toBe(200);
    expect((await teacherAgent.get('/api/v1/auth/me')).status).toBe(401);
    const refresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${cookies.refresh_token.value}`);
    expect(refresh.status).toBe(401);
    expect(await Session.countDocuments({ userId: school.teacher._id })).toBe(0);
  });

  it('tells open devices that the data was replaced', async () => {
    const version = async () => (await agent.get('/api/v1/subjects')).headers['x-data-version'];
    const file = await downloadFile(agent);
    await version();
    const before = await version();
    await restore(agent, file);
    expect(await version()).not.toBe(before);
  });

  it('keeps accounts that became an admin later, and gives orphaned content an owner', async () => {
    const { teacher } = school;
    const gone = new mongoose.Types.ObjectId();
    const file = rewriteBackup(await downloadFile(agent), ([header, ...records]) => [
      { ...header, admins: [...header.admins, gone.toHexString()] },
      ...records.map(([name, record]) =>
        name === 'questionBanks'
          ? [name, { ...record, teacherId: { $oid: gone.toHexString() } }]
          : [name, record],
      ),
    ]);
    await User.updateOne({ _id: teacher._id }, { role: 'admin' });
    await restore(agent, file);

    expect(await User.findById(teacher._id)).toMatchObject({ role: 'admin' });
    const bank = await mongoose.connection.db.collection('questionBanks').findOne();
    expect(bank.teacherId.equals(admin._id)).toBe(true);
  });

  it('cleans lesson content, which an edited file could misuse', async () => {
    const file = rewriteBackup(await downloadFile(agent), (lines) =>
      lines.map((line) =>
        line[0] === 'lessons'
          ? [line[0], { ...line[1], content: '<p>Hi</p><script>alert(1)</script>' }]
          : line,
      ),
    );
    await restore(agent, file);
    expect(await Lesson.distinct('content')).toEqual(['<p>Hi</p>']);
  });

  it('requires a valid file, a backup of how things are now, and the word RESTORE', async () => {
    const checked = await upload(agent, await downloadFile(agent));
    expect(checked.backup.tables).toContainEqual({
      name: 'users',
      label: 'Teachers and students',
      now: 3,
      backup: 3,
    });

    const early = await startRestore(agent, checked.id);
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe('SAFETY_BACKUP_REQUIRED');
    await downloadFile(agent, { uploadId: checked.id });
    expect((await startRestore(agent, checked.id, { confirmation: 'restore' })).status).toBe(400);
    expect((await startRestore(agent, new mongoose.Types.ObjectId().toHexString())).status).toBe(
      404,
    );

    const { agent: otherAdmin } = await signInAs(app, { role: 'admin' });
    expect((await startRestore(otherAdmin, checked.id)).status).toBe(404);
    expect((await agent.delete(`${API}/uploads/${checked.id}`)).status).toBe(200);
    expect((await agent.get(`${API}/uploads/${checked.id}`)).status).toBe(404);
  });
});

describe('permissions', () => {
  const id = new mongoose.Types.ObjectId().toHexString();
  const endpoints = [
    ['post', '/download', { password: TEST_PASSWORD }],
    ['post', '/uploads', {}],
    ['get', `/uploads/${id}`],
    ['delete', `/uploads/${id}`],
    ['post', '/restores', { uploadId: id, password: TEST_PASSWORD, confirmation: 'RESTORE' }],
    ['get', `/restores/${id}`],
  ];

  it.each(endpoints)('%s %s is for admins only', async (method, url, body) => {
    const visitor = request(app);
    expect((await visitor[method](API + url).send(body)).status).toBe(401);
    for (const role of ['teacher', 'student']) {
      const { agent: other } = await signInAs(app, { role });
      expect((await other[method](API + url).send(body)).status).toBe(403);
    }
  });

  it('refuses a wrong password for downloading and restoring', async () => {
    const before = await dumpData();
    const checked = await upload(agent, await downloadFile(agent));
    await downloadFile(agent, { uploadId: checked.id });
    const attempts = [
      await agent.post(`${API}/download`).send({ password: 'wrong-password' }),
      await startRestore(agent, checked.id, { password: 'wrong-password' }),
    ];
    for (const res of attempts) {
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_CURRENT_PASSWORD');
    }
    expect(await dumpData()).toEqual(before);
    expect(await AuditLog.countDocuments({ action: 'auth.confirmation_failed' })).toBe(2);
  });

  it('counts wrong passwords together with those for signing in', async () => {
    const strict = createApp({ ...env, AUTH_RATE_LIMIT_MAX: 3 });
    const { agent: limited } = await signInAs(strict, { role: 'admin', email: 'l@school.test' });
    const wrong = { password: 'wrong-password' };
    await limited.post(`${API}/download`).send(wrong);
    await limited.post(`${API}/download`).send(wrong);
    await request(strict)
      .post('/api/v1/auth/login')
      .send({ email: 'l@school.test', ...wrong });
    expect((await limited.post(`${API}/download`).send({ password: TEST_PASSWORD })).status).toBe(
      429,
    );
  });
});

describe('refusing files', () => {
  it.each([
    ['empty', () => Buffer.alloc(0), /damaged|empty/],
    ['not gzip', () => Buffer.from('hello'), /damaged/],
    ['cut off', (file) => file.subarray(0, file.length - 20), /damaged or cut off/],
    [
      'duplicate',
      (file) => rewriteBackup(file, (lines) => [lines[0], lines[1], ...lines.slice(1)]),
      /in the file twice/,
    ],
    [
      'another app',
      (file) => rewriteBackup(file, ([header, ...rest]) => [{ ...header, app: 'other' }, ...rest]),
      /different app/,
    ],
    [
      'newer',
      (file) => rewriteBackup(file, ([header, ...rest]) => [{ ...header, version: 2 }, ...rest]),
      /newer version/,
    ],
    [
      'made by the server command',
      (file) => rewriteBackup(file, ([header, ...rest]) => [{ ...header, full: true }, ...rest]),
      /server command/,
    ],
  ])('%s: explains why, and changes nothing', async (_name, change, message) => {
    const file = await downloadFile(agent);
    const before = await dumpData();
    const checked = await upload(agent, change(file));
    expect(checked.state).toBe('invalid');
    expect(checked.error).toMatch(message);
    await downloadFile(agent, { uploadId: checked.id });
    expect((await startRestore(agent, checked.id)).status).toBe(409);
    expect(await dumpData()).toEqual(before);
  });

  it('refuses an account with the email of an admin', async () => {
    const file = await downloadFile(agent);
    await createTestUser({ role: 'admin', email: 'moved@school.test' });
    const changed = rewriteBackup(file, (lines) =>
      lines.map((line) =>
        line[1]?.email === 'sam@school.test'
          ? [line[0], { ...line[1], email: 'moved@school.test' }]
          : line,
      ),
    );
    expect((await upload(agent, changed)).error).toMatch(/same email as an admin/);
  });

  it('refuses a file that is too large, or of another type', async () => {
    const large = await agent
      .post(`${API}/uploads`)
      .set({ 'Content-Type': 'application/gzip', 'Content-Length': String(60 * 1024 * 1024) })
      .send(Buffer.alloc(10))
      .catch((error) => error.response ?? { status: 413 });
    expect(large.status).toBe(413);
    expect((await agent.post(`${API}/uploads`).send({ a: 1 })).status).toBe(415);
  });
});

describe('failures and restarts', () => {
  let folder;
  let file;

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'backup-test-'));
  });
  afterAll(() => rm(folder, { recursive: true, force: true }));
  beforeEach(async () => {
    file = path.join(folder, 'backup.jsonl.gz');
    await writeFile(file, await downloadFile(agent));
  });

  const options = (extra = {}) => ({
    limits: WEB_LIMITS,
    accounts: async (header) => ({ kept: await findKeptAccounts(header), ownerId: admin._id }),
    ...extra,
  });

  /** As if the server had stopped a while ago. */
  async function stop(lock) {
    lock.stopHeartbeat();
    await mongoose.connection.db
      .collection('maintenance')
      .updateOne({ _id: 'lock' }, { $set: { heartbeatAt: new Date(0) } });
  }

  it('checks the file again while restoring: one that changed since does nothing', async () => {
    await Subject.updateMany({}, { description: 'now' });
    const before = await dumpData();
    await writeFile(
      file,
      rewriteBackup(await downloadFile(agent), (lines) => [
        ...lines.slice(0, -1),
        ['notifications', { _id: 'not an id' }],
      ]),
    );
    const lock = await acquireLock('restore');
    await expect(runRestore(lock, file, options())).rejects.toThrow(/invalid value/);
    expect(await dumpData()).toEqual(before);
    expect(await temporaryCollections()).toEqual([]);
    expect(await readLock()).toBeNull();
  });

  it('changes nothing when the database fails while loading', async () => {
    await Subject.updateMany({}, { description: 'now' });
    const before = await dumpData();
    const { insertMany: insert } = mongoose.mongo.Collection.prototype;
    const insertMany = vi.spyOn(mongoose.mongo.Collection.prototype, 'insertMany');
    let calls = 0;
    insertMany.mockImplementation(async function insertOrFail(...args) {
      calls += 1;
      if (calls === 4) throw new Error('disk full');
      return insert.apply(this, args);
    });
    const lock = await acquireLock('restore');
    await expect(runRestore(lock, file, options())).rejects.toThrow('disk full');
    insertMany.mockRestore();
    expect(await dumpData()).toEqual(before);
    expect(await temporaryCollections()).toEqual([]);
  });

  it('removes what a server loaded before it stopped', async () => {
    const before = await dumpData();
    const lock = await acquireLock('restore');
    await loadStaging(lock.lockId, file, options());
    expect(await temporaryCollections()).not.toEqual([]);
    await stop(lock);
    // Nothing was changed, so others can go on even before the cleaning.
    expect((await agent.post('/api/v1/subjects').send({ name: 'Free' })).status).toBe(201);
    await Subject.deleteOne({ name: 'Free' });

    await recoverRestore();
    expect(await dumpData()).toEqual(before);
    expect(await temporaryCollections()).toEqual([]);
    expect(await readLock()).toBeNull();
  });

  it('finishes a swap that a stopped server left halfway', async () => {
    const { running } = school;
    const before = await dumpData({ omit: [running._id] });
    await Subject.updateMany({}, { description: 'after the backup' });
    await Lesson.deleteMany({});
    const lock = await acquireLock('restore', { actorId: admin._id });
    const { collections, counts, header } = await loadStaging(lock.lockId, file, options());
    await markReady(lock, { collections, counts, backupCreatedAt: header.createdAt });
    await swapCollections({ lockId: lock.lockId, collections: collections.slice(0, 2) });
    await stop(lock);
    expect((await agent.post('/api/v1/subjects').send({ name: 'No' })).status).toBe(503);

    await recoverRestore();
    expect(await dumpData({ omit: [running._id] })).toEqual(before);
    expect(await temporaryCollections()).toEqual([]);
    expect(await readLock()).toBeNull();
    // The page of the admin who was waiting gets the right answer.
    expect(await waitForRestore(agent, lock.lockId)).toMatchObject({ state: 'done' });
    expect((await agent.post('/api/v1/subjects').send({ name: 'Yes' })).status).toBe(201);
  });

  it('cannot be marked ready after losing its lock', async () => {
    const lock = await acquireLock('restore');
    await stop(lock);
    const next = await acquireLock('restore');
    await expect(markReady(lock, {})).rejects.toThrow(/lost its lock/);
    next.stopHeartbeat();
    await releaseLock(next);
  });

  it('refuses every other change meanwhile, from requests and background jobs', async () => {
    const { other, running } = school;
    const student = request.agent(app);
    await student
      .post('/api/v1/auth/login')
      .send({ email: 'olga@school.test', password: TEST_PASSWORD });
    await Attempt.updateOne({ _id: running._id }, { expiresAt: new Date(0) });
    const lock = await acquireLock('restore');
    const before = await dumpData();

    const refused = [
      await agent.post('/api/v1/subjects').send({ name: 'No' }),
      await agent.patch(`/api/v1/users/${other._id}`).send({ firstName: 'No' }),
      await student.put(`/api/v1/attempts/${running._id}/answers`).send({ answers: [] }),
      await login('sam@school.test'),
      await agent.post(`${API}/download`).send({ password: TEST_PASSWORD }),
    ];
    for (const res of refused) {
      expect(res.status).toBe(503);
      expect(res.body.error.message).toBe('A backup is being restored. Try again in a minute.');
    }
    // Reading an overdue attempt normally closes it.
    expect((await student.get(`/api/v1/attempts/${running._id}`)).status).toBe(200);
    expect(await sweepOverdue()).toBe(0);
    expect(await dumpData()).toEqual(before);
    await expect(acquireLock('restore')).rejects.toThrow(/is being restored/);

    // The admin's session can be renewed, to keep following the progress.
    expect((await agent.post('/api/v1/auth/refresh')).status).toBe(200);
    expect((await student.post('/api/v1/auth/refresh')).status).toBe(503);
    expect((await agent.get('/api/v1/subjects')).status).toBe(200);

    lock.stopHeartbeat();
    await releaseLock(lock);
    expect(await sweepOverdue()).toBe(1);
    expect((await student.post('/api/v1/auth/refresh')).status).toBe(200);
  });

  it('answers only health checks until an interrupted restore is finished', async () => {
    const starting = createApp(env, { isReady: () => false });
    expect((await request(starting).get('/api/v1/subjects')).status).toBe(503);
    expect((await request(starting).get('/api/v1/health/live')).status).toBe(200);
  });

  it('leaves no uploaded file behind', async () => {
    const count = async () =>
      (await readdir(tmpdir())).filter((name) => name.startsWith('elearning-restore-')).length;
    const before = await count();
    await restore(agent, await downloadFile(agent));
    await vi.waitFor(async () => expect(await count()).toBeLessThanOrEqual(before));
  });
});
