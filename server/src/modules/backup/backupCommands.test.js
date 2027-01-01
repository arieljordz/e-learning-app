import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../../config/db.js';
import { dumpData, rewriteBackup, seedSchool } from '../../test/backupHelpers.js';
import { TEST_PASSWORD, createTestUser } from '../../test/helpers.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { verifyPassword } from '../auth/password.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Subject } from '../subjects/subject.model.js';
import { User } from '../users/user.model.js';
import { writeBackup } from './backup.service.js';
import {
  backupFileName,
  resolveTarget,
  restoreIntoEmptyDatabase,
  saveFullBackup,
} from './backupCommands.js';
import { readLock } from './maintenance.js';

// A replica set, like Atlas: backups then come from a snapshot.
let mongo;
let folder;
let admin;

beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDatabase(mongo.getUri('school'), { retries: 1 });
  await mongoose.connection.syncIndexes();
});
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'backup-command-'));
  await switchTo('school');
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
  admin = await createTestUser({ role: 'admin', email: 'ada@school.test' });
  await seedSchool(admin);
  await AuditLog.create({ action: 'auth.login', metadata: { email: 'x@school.test' } });
  return () => rm(folder, { recursive: true, force: true });
});
afterAll(async () => {
  await disconnectDatabase();
  await mongo?.stop();
});

/** Connect to another database on the test server, without creating anything in it. */
async function switchTo(name) {
  if (mongoose.connection.name === name) return;
  await disconnectDatabase();
  await mongoose.connect(mongo.getUri(name), { autoIndex: false, autoCreate: false });
}

async function switchToEmpty() {
  await switchTo(`empty_${new mongoose.Types.ObjectId().toHexString()}`);
}

const collectionNames = async () =>
  (await mongoose.connection.db.listCollections().toArray()).map(({ name }) => name);

describe('snapshot', () => {
  it('has the data of one moment, without pausing changes', async () => {
    const chunks = [];
    let changed;
    const destination = new Writable({
      highWaterMark: 1,
      write(chunk, _encoding, done) {
        chunks.push(chunk);
        // Once the backup is under way.
        changed ??= (async () => {
          expect(await readLock()).toBeNull();
          await Subject.create({ name: 'Too late', createdBy: admin._id });
          await Lesson.deleteMany({});
        })();
        changed.then(() => done(), done);
      },
    });
    // More than fits in the buffers, so reading is still going on when data changes.
    for (let index = 0; index < 30; index += 1) {
      await Subject.collection.insertOne({
        name: `Filler ${index}`,
        createdBy: admin._id,
        description: randomBytes(50_000).toString('hex'),
      });
    }
    const counts = await writeBackup(destination);
    const text = gunzipSync(Buffer.concat(chunks)).toString();
    expect(text).not.toContain('Too late');
    expect(counts.lessons).toBe(2);
    expect(await Lesson.countDocuments()).toBe(0);
  });
});

describe('backup command', () => {
  it('includes admins and the activity log, and leaves no partial file', async () => {
    const { file, counts, problem } = await saveFullBackup(folder);
    expect(problem).toBeNull();
    expect(counts).toMatchObject({ users: 4, auditlogs: 1 });
    expect(await readdir(folder)).toEqual([path.basename(file)]);
    expect(path.basename(file)).toMatch(/^e-learning-app-\d{4}-\d\d-\d\d-\d{4}\.jsonl\.gz$/);
    expect(gunzipSync(await readFile(file)).toString()).toContain('ada@school.test');
    await expect(saveFullBackup(folder)).rejects.toThrow(/exists already/);
  });

  it('leaves no file when it fails, and warns about data it could not restore', async () => {
    const lesson = await Lesson.collection.insertOne({ content: '"'.repeat(9 * 1024 * 1024) });
    await expect(saveFullBackup(folder)).rejects.toThrow(/too large/);
    expect(await readdir(folder)).toEqual([]);

    await Lesson.collection.updateOne({ _id: lesson.insertedId }, { $set: { content: '' } });
    expect((await saveFullBackup(folder)).problem).toMatch(/"title"/);
  });

  it('names files after the local time', () => {
    expect(backupFileName(new Date(2027, 0, 5, 9, 7))).toBe(
      'e-learning-app-2027-01-05-0907.jsonl.gz',
    );
  });
});

describe('restore command', () => {
  it('recovers everything, the admin sign-in included, in an empty database', async () => {
    const { file } = await saveFullBackup(folder);
    const attempts = mongoose.connection.db.collection('quizAttempts');
    const { _id: running } = await attempts.findOne({ status: 'in_progress' });
    const before = await dumpData({ omit: [running] });
    await switchToEmpty();
    await restoreIntoEmptyDatabase(file);

    expect(await dumpData({ omit: [running] })).toEqual(before);
    const { passwordHash } = await User.findOne({ email: 'ada@school.test' }).select(
      '+passwordHash',
    );
    expect(await verifyPassword(TEST_PASSWORD, passwordHash)).toBe(true);
    expect(await AuditLog.distinct('action')).toEqual(['auth.login', 'backup.restored']);
  });

  it('refuses a database that has anything in it', async () => {
    const { file } = await saveFullBackup(folder);
    const before = await dumpData();
    await expect(restoreIntoEmptyDatabase(file)).rejects.toThrow(/not empty/);
    expect(await dumpData()).toEqual(before);

    await switchToEmpty();
    await mongoose.connection.db.createCollection('anything');
    await expect(restoreIntoEmptyDatabase(file)).rejects.toThrow(/not empty/);
    expect(await collectionNames()).toEqual(['anything']);
  });

  it('restores a downloaded backup with a new admin, who owns what admins owned', async () => {
    const file = path.join(folder, 'web.jsonl.gz');
    await writeBackup(createWriteStream(file));
    await switchToEmpty();
    await expect(restoreIntoEmptyDatabase(file)).rejects.toThrow(/SEED_ADMIN_EMAIL/);
    expect(await collectionNames()).toEqual([]);

    await restoreIntoEmptyDatabase(file, {
      newAdmin: {
        email: 'new@school.test',
        password: TEST_PASSWORD,
        firstName: 'New',
        lastName: 'Admin',
      },
    });
    const created = await User.findOne({ role: 'admin' });
    expect(created.email).toBe('new@school.test');
    expect(await Lesson.exists({ title: 'By the admin', teacherId: created._id })).not.toBeNull();
  });

  it('leaves the database empty when the file is damaged', async () => {
    const { file } = await saveFullBackup(folder);
    const damaged = rewriteBackup(await readFile(file), (lines) => [...lines, ['nope', {}]]);
    await writeFile(file, damaged);
    await switchToEmpty();
    await expect(restoreIntoEmptyDatabase(file)).rejects.toThrow(/does not have/);
    expect(await collectionNames()).toEqual([]);
  });

  it('finds the new database on the same server', () => {
    const uri = 'mongodb+srv://u:p@host.test/elearning-db?retryWrites=true';
    expect(resolveTarget('copy', uri)).toBe('mongodb+srv://u:p@host.test/copy?retryWrites=true');
    expect(resolveTarget('mongodb://other/x', uri)).toBe('mongodb://other/x');
    expect(resolveTarget('copy', 'mongodb://a,b')).toBe('mongodb://a,b/copy');
    expect(() => resolveTarget('a/b', uri)).toThrow(/letters/);
  });
});
