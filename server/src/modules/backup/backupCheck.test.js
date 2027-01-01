import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeBackup } from '../../test/backupHelpers.js';
import { checkBackup } from './backupCheck.js';
import { WEB_LIMITS } from './backupFormat.js';

const oid = (n) => ({ $oid: String(n).padStart(24, '0') });
const int = (n) => ({ $numberInt: String(n) });
const date = { $date: { $numberLong: '1790000000000' } };

const HEADER = {
  app: 'e-learning-app',
  version: 1,
  createdAt: '2026-12-31T10:00:00.000Z',
  full: false,
  admins: [oid(1).$oid],
};
const user = (n, extra = {}) => [
  'users',
  {
    _id: oid(n),
    firstName: 'Secret',
    lastName: 'Name',
    email: `u${n}@school.test`,
    passwordHash: 'hash',
    role: 'student',
    createdBy: null,
    createdAt: date,
    ...extra,
  },
];
const subject = (n, extra = {}) => [
  'subjects',
  { _id: oid(n), name: `Subject ${n}`, createdBy: oid(1), isArchived: false, ...extra },
];
const lesson = (n, extra = {}) => [
  'lessons',
  { _id: oid(n), title: 'L', subjectId: oid(20), teacherId: oid(10), ...extra },
];

let folder;
beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'backup-check-'));
});
afterAll(() => rm(folder, { recursive: true, force: true }));

async function check(content, options = {}) {
  const file = path.join(folder, `${Math.random()}.gz`);
  await writeFile(file, Array.isArray(content) ? makeBackup(content) : content);
  return checkBackup(file, { limits: WEB_LIMITS, ...options });
}

describe('checking a backup', () => {
  it('accepts a correct file and counts its records', async () => {
    const { counts, header } = await check([
      HEADER,
      // Created by an account that comes later.
      user(10, { createdBy: oid(11), role: 'teacher' }),
      user(11),
      subject(20),
      lesson(30, { classIds: [] }),
    ]);
    expect(counts).toMatchObject({ users: 2, subjects: 1, lessons: 1, quizzes: 0 });
    expect(header.createdAt).toEqual(new Date(HEADER.createdAt));
  });

  it.each([
    ['no lines', gzipSync(''), /empty/],
    ['only a header', [HEADER], /no records/],
    ['another kind of file', gzipSync('name,email\n'), /not a backup of this app/],
    ['a header without a version', [{ app: HEADER.app }, user(10)], /not a backup of this app/],
    ['a damaged date', [{ ...HEADER, createdAt: 'x' }, user(10)], /first line/],
    ['an unknown table', [HEADER, ['sessions', { _id: oid(5) }]], /table this app does not have/],
    ['activity in a download', [HEADER, ['auditlogs', { _id: oid(5) }]], /does not have/],
    ['a line that is no record', [HEADER, ['users']], /not a record/],
    ['a line that is no JSON', gzipSync(`${JSON.stringify(HEADER)}\n["users", {\n`), /damaged/],
    ['a last line without its end', gzipSync(`${JSON.stringify(HEADER)}\n["us`), /cut off/],
    ['tables in the wrong order', [HEADER, subject(20), user(10)], /not in its place/],
    ['an admin account', [HEADER, user(10, { role: 'admin' })], /admin account/],
    ['an unknown role', [HEADER, user(10, { role: 'owner' })], /"role"/],
    ['a missing field', [HEADER, user(10, { email: undefined })], /"email"/],
    ['a number as text', [HEADER, user(10, { firstName: int(5) })], /"firstName"/],
    ['a date as text', [HEADER, user(10, { createdAt: '2026-01-01' })], /"createdAt"/],
    ['an operator as value', [HEADER, user(10, { email: { $gt: '' } })], /"email"/],
    ['an id of the wrong type', [HEADER, ['users', { ...user(10)[1], _id: 'x' }]], /"_id"/],
    ['the same id twice', [HEADER, user(10), user(10, { email: 'b@x.test' })], /twice/],
    ['the id of an admin', [HEADER, user(1)], /twice/],
    ['the same email twice', [HEADER, user(10), user(11, { email: 'u10@school.test' })], /duplic/],
    [
      'the same subject in other capitals',
      [HEADER, user(10), subject(20, { name: 'Art' }), subject(21, { name: 'ART' })],
      /duplicate/,
    ],
    ['a missing teacher', [HEADER, subject(20), lesson(30)], /missing record \(teacherId\)/],
    [
      'a missing class',
      [HEADER, user(10), subject(20), lesson(30, { classIds: [oid(99)] })],
      /missing record \(classIds\)/,
    ],
    ['a missing creator', [HEADER, user(10, { createdBy: oid(99) })], /createdBy/],
  ])('refuses %s', async (_name, content, message) => {
    const error = await check(content).catch((thrown) => thrown);
    expect(error).toMatchObject({ statusCode: 400, code: 'INVALID_BACKUP' });
    expect(error.message).toMatch(message);
    expect(error.message).not.toMatch(/Secret|@/);
  });

  it('refuses long lines and large files without reading them whole', async () => {
    const content = [HEADER, user(10, { firstName: 'x'.repeat(5_000) })];
    await expect(
      check(content, { limits: { ...WEB_LIMITS, maxLineBytes: 1_000 } }),
    ).rejects.toThrow(/line longer/);
    await expect(
      check(content, { limits: { ...WEB_LIMITS, maxTotalBytes: 2_000 } }),
    ).rejects.toThrow(/too large/);
  });

  it('brings an older backup up to date', async () => {
    const records = [];
    await check([HEADER, user(10, { firstName: undefined, givenName: 'Old' })], {
      formatVersion: 3,
      upgrades: {
        1: (collection, { givenName, ...record }) => ({ ...record, firstName: givenName }),
      },
      onRecord: (_collection, record) => records.push(record),
    });
    expect(records[0]).toMatchObject({
      firstName: 'Old',
      // Fields that did not exist yet get their default.
      isActive: true,
      showOnLeaderboards: false,
    });
    expect(records[0].givenName).toBeUndefined();
  });
});
