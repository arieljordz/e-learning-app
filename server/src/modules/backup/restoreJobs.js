import { createWriteStream } from 'node:fs';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import mongoose from 'mongoose';
import { logger } from '../../config/logger.js';
import { AppError } from '../../utils/AppError.js';
import { recordAudit } from '../audit/audit.service.js';
import { countRecords } from './backup.service.js';
import { checkBackup } from './backupCheck.js';
import { collectionsFor } from './backupCollections.js';
import { MAX_UPLOAD_BYTES, WEB_LIMITS, invalidBackup } from './backupFormat.js';
import { acquireLock, readLastRestore, readLock } from './maintenance.js';
import { createPreparer, findKeptAccounts } from './restoreRecords.js';
import { runRestore } from './restore.service.js';

const TEMP_PREFIX = 'elearning-restore-';
const KEEP_UPLOAD_MS = 30 * 60_000;
const ABANDONED_MS = 24 * 60 * 60_000;

/** One uploaded file per admin, on this server's disk. Lost on a restart, like the disk. */
const uploads = new Map();
/** Progress of restores by this server; the outcome is also in the database. */
const restores = new Map();

const removeFolder = (folder) => rm(folder, { recursive: true, force: true }).catch(() => {});

function forgetUpload(upload) {
  clearTimeout(upload.timer);
  if (uploads.get(upload.adminId) === upload) uploads.delete(upload.adminId);
}

async function discardUpload(upload) {
  forgetUpload(upload);
  await removeFolder(path.dirname(upload.file));
}

/** Files of a server that stopped. They hold private data, so don't leave them around. */
export async function removeOldUploads() {
  for (const name of await readdir(tmpdir())) {
    if (!name.startsWith(TEMP_PREFIX)) continue;
    const folder = path.join(tmpdir(), name);
    const info = await stat(folder).catch(() => null);
    if (info && Date.now() - info.mtimeMs > ABANDONED_MS) await removeFolder(folder);
  }
}

const tooLarge = () =>
  new AppError(`The file is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`, {
    statusCode: 413,
    code: 'PAYLOAD_TOO_LARGE',
  });

const limitSize = () => {
  let size = 0;
  return new Transform({
    transform(chunk, _encoding, callback) {
      size += chunk.length;
      callback(size > MAX_UPLOAD_BYTES ? tooLarge() : null, chunk);
    },
  });
};

/** What a person may know about a failure. The log gets no values from the file. */
function describeFailure(error, fallback) {
  if (error instanceof AppError) return error.message;
  logger.error(
    { name: error.name, code: error.code, stack: stackOf(error) },
    'Restore work failed',
  );
  return fallback;
}

/** The places in the code, without the message, which can quote a record. */
const stackOf = (error) => error.stack?.split('\n').filter((line) => /^\s+at /.test(line));

const toPercent = (read, size) => Math.min(100, Math.floor((read / size) * 100));

const accountsFor = (adminId) => async (header) => {
  if (header.full) {
    throw invalidBackup(
      'This backup was made with the server command and contains admin accounts. ' +
        'Restore it with the server command.',
    );
  }
  return { kept: await findKeptAccounts(header), ownerId: adminId };
};

async function checkUpload(upload) {
  try {
    let prepare;
    const { header, counts } = await checkBackup(upload.file, {
      limits: WEB_LIMITS,
      onRead: (read) => {
        upload.percent = toPercent(read, upload.size);
      },
      onHeader: async (fileHeader) => {
        prepare = createPreparer(fileHeader, await accountsFor(upload.adminId)(fileHeader));
      },
      // The same changes as when restoring, to find what would make it fail.
      onRecord: (collection, record) => {
        prepare(collection, record);
      },
    });
    const now = await countRecords();
    upload.backup = {
      createdAt: header.createdAt,
      tables: collectionsFor(header).map(({ name, label }) => ({
        name,
        label,
        now: now[name],
        backup: counts[name],
      })),
    };
    upload.state = 'valid';
  } catch (error) {
    upload.state = 'invalid';
    upload.error = describeFailure(error, 'The file could not be checked. Please try again.');
    await removeFolder(path.dirname(upload.file));
  }
}

/** Store an uploaded file and start checking it. Ask getUpload() for the outcome. */
export async function receiveUpload(stream, { adminId, declaredSize }) {
  if (declaredSize > MAX_UPLOAD_BYTES) throw tooLarge();
  const previous = uploads.get(adminId);
  if (previous) await discardUpload(previous);

  const folder = await mkdtemp(path.join(tmpdir(), TEMP_PREFIX));
  const file = path.join(folder, 'upload.jsonl.gz');
  try {
    await pipeline(stream, limitSize(), createWriteStream(file, { mode: 0o600 }));
  } catch (error) {
    await removeFolder(folder);
    throw error;
  }
  const { size } = await stat(file);
  const upload = {
    id: new mongoose.Types.ObjectId().toHexString(),
    adminId,
    file,
    size,
    state: 'checking',
    percent: 0,
    error: null,
    backup: null,
    hasSafetyBackup: false,
  };
  upload.timer = setTimeout(() => discardUpload(upload), KEEP_UPLOAD_MS).unref();
  uploads.set(adminId, upload);
  checkUpload(upload);
  return toUploadDTO(upload);
}

const toUploadDTO = ({ id, state, percent, error, backup, hasSafetyBackup }) => ({
  id,
  state,
  percent,
  error,
  backup,
  hasSafetyBackup,
});

function findUpload(id, adminId) {
  const upload = uploads.get(adminId);
  if (upload?.id !== id) {
    throw AppError.notFound('This file is no longer on the server. Choose it again.');
  }
  return upload;
}

export const getUpload = (id, adminId) => toUploadDTO(findUpload(id, adminId));

export const cancelUpload = (id, adminId) => discardUpload(findUpload(id, adminId));

/** Remember that this admin has downloaded how things are now, as the way back. */
export function noteSafetyBackup(id, adminId) {
  const upload = uploads.get(adminId);
  if (upload?.id === id) upload.hasSafetyBackup = true;
}

/** Start replacing all data. Ask getRestore() for progress and the outcome. */
export async function startRestore(uploadId, { admin, ip }) {
  const upload = findUpload(uploadId, admin.id);
  if (upload.state !== 'valid') {
    throw AppError.conflict('UPLOAD_NOT_VALID', 'This file has not passed the check.');
  }
  if (!upload.hasSafetyBackup) {
    throw AppError.conflict(
      'SAFETY_BACKUP_REQUIRED',
      'First download a backup of how things are now.',
    );
  }
  const lock = await acquireLock('restore', {
    actorId: new mongoose.Types.ObjectId(admin.id),
    ip,
  });
  // From now on the file belongs to the restore.
  forgetUpload(upload);

  const restore = { id: lock.lockId, state: 'loading', percent: 0, error: null };
  restores.set(restore.id, restore);
  runRestore(lock, upload.file, {
    limits: WEB_LIMITS,
    accounts: accountsFor(admin.id),
    onRead: (read) => {
      restore.percent = toPercent(read, upload.size);
    },
    onSwap: () => {
      restore.state = 'finishing';
    },
  })
    .then(() => {
      restore.state = 'done';
    })
    .catch(async (error) => {
      restore.error = `${describeFailure(error, 'The restore failed.')} Nothing was changed.`;
      restore.state = 'failed';
      await recordAudit({ actorId: admin.id, action: 'backup.restore_failed', ip });
    })
    .finally(() => removeFolder(path.dirname(upload.file)));
  return { ...restore };
}

/** Also answers for a restore that was running when the server restarted. */
export async function getRestore(id) {
  const restore = restores.get(id);
  if (restore) return { ...restore };
  // In this order: a restore that finishes in between has stored its result first.
  const lock = await readLock();
  if (lock?.lockId === id) return { id, state: lock.phase, percent: null, error: null };
  const last = await readLastRestore();
  if (last?.restoreId === id) return { id, state: 'done', percent: 100, error: null };
  return {
    id,
    state: 'failed',
    percent: null,
    error: 'The server stopped before the restore was ready. Nothing was changed.',
  };
}
