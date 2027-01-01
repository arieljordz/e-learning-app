import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { logger } from '../../config/logger.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Pauses changes to data while a backup is restored. The lock is a document in
 * the database, so it also holds for other servers on the same database.
 *
 * { _id: 'lock', kind: 'restore' | 'backup', lockId, phase, heartbeatAt, ... }
 * `phase` is 'loading' until every record is stored beside the real data, then
 * 'ready': from there a restore is always finished, never undone.
 */
const LOCK = 'lock';
const LAST_RESTORE = 'lastRestore';
const HEARTBEAT_MS = 5_000;
/** A lock without a sign of life for this long belongs to a server that stopped. */
export const STALE_MS = 20_000;
const DRAIN_MS = 30_000;
const VERSION_MAX_AGE_MS = 10_000;

const MESSAGES = {
  restore: 'A backup is being restored. Try again in a minute.',
  backup: 'A backup is being made. Try again in a minute.',
};

const maintenance = () => mongoose.connection.db.collection('maintenance');
const isConnected = () => mongoose.connection.readyState === 1;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const isStale = (lock) => Date.now() - lock.heartbeatAt.getTime() > STALE_MS;

const changesPaused = (kind) =>
  new AppError(MESSAGES[kind] ?? MESSAGES.restore, {
    statusCode: 503,
    code: 'CHANGES_PAUSED',
  });

export const readLock = () => maintenance().findOne({ _id: LOCK });

/** The lock that now forbids changes, or null. */
export async function getActiveLock() {
  if (!isConnected()) return null;
  const lock = await readLock();
  // Nothing was changed yet, so a stopped server must not block the others.
  return lock && (lock.phase === 'ready' || !isStale(lock)) ? lock : null;
}

export async function assertChangesAllowed() {
  const lock = await getActiveLock();
  if (lock) throw changesPaused(lock.kind);
}

/** Requests of this server that may still be changing data. */
let changesInFlight = 0;

/** These change no backed-up data, or check the lock themselves. */
const EXEMPT = /^\/(auth\/(refresh|logout)|backup)(\/|$)/i;
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Middleware: refuse every change while a backup is being restored. */
export async function refuseChangesWhilePaused(req, res, next) {
  if (READ_METHODS.has(req.method) || EXEMPT.test(req.path)) return next();
  // Counted before looking at the lock: a restore takes the lock, then waits for
  // this count, so no change can slip in between.
  changesInFlight += 1;
  res.once('close', () => {
    changesInFlight -= 1;
  });
  await assertChangesAllowed();
  return next();
}

async function waitForChangesInFlight() {
  const deadline = Date.now() + DRAIN_MS;
  while (changesInFlight > 0) {
    if (Date.now() > deadline) {
      throw new AppError('The server is busy. Nothing was changed. Please try again.', {
        statusCode: 503,
        code: 'SERVER_BUSY',
      });
    }
    await sleep(50);
  }
}

/** Keep showing that this server is alive, until the returned function is called. */
export function keepAlive(lockId) {
  const timer = setInterval(() => {
    maintenance()
      .updateOne({ _id: LOCK, lockId }, { $set: { heartbeatAt: new Date() } })
      .catch((error) => logger.warn({ code: error.code }, 'Maintenance heartbeat failed'));
  }, HEARTBEAT_MS);
  timer.unref();
  return () => clearInterval(timer);
}

/**
 * Take the lock, or throw when it is taken. Changes are only really paused once
 * `settle()` resolves: then those that had already started are done.
 */
export async function acquireLock(kind, details = {}) {
  const lockId = new mongoose.Types.ObjectId().toHexString();
  const lock = { _id: LOCK, kind, lockId, phase: 'loading', owner: randomUUID(), ...details };
  const insert = () => maintenance().insertOne({ ...lock, heartbeatAt: new Date() });
  // Left by a server that stopped before changing anything.
  await maintenance().deleteOne({
    _id: LOCK,
    phase: 'loading',
    heartbeatAt: { $lt: new Date(Date.now() - STALE_MS) },
  });
  try {
    await insert();
  } catch (error) {
    if (error.code === 11000) throw changesPaused((await readLock())?.kind);
    throw error;
  }
  const stopHeartbeat = keepAlive(lockId);
  return { ...lock, settle: waitForChangesInFlight, stopHeartbeat };
}

/**
 * Give the lock back before anything was changed. Resolves to false when it is
 * no longer ours to give back, or already 'ready'.
 */
export async function releaseLock({ lockId }) {
  const { deletedCount } = await maintenance().deleteOne({ _id: LOCK, lockId, phase: 'loading' });
  return deletedCount === 1;
}

/**
 * From here the restore will be finished, whatever happens. Fails if the lock went
 * stale, because other servers may have accepted changes since.
 */
export async function markReady({ lockId }, details) {
  const { matchedCount } = await maintenance().updateOne(
    {
      _id: LOCK,
      lockId,
      phase: 'loading',
      heartbeatAt: { $gt: new Date(Date.now() - STALE_MS) },
    },
    { $set: { ...details, phase: 'ready' } },
    { writeConcern: { w: 'majority', journal: true } },
  );
  if (matchedCount !== 1) throw new Error('The restore lost its lock');
}

/** Take over from a server that stopped. Resolves to false if another one was faster. */
export async function takeOverLock({ lockId, heartbeatAt }) {
  const { matchedCount } = await maintenance().updateOne(
    { _id: LOCK, lockId, heartbeatAt },
    { $set: { heartbeatAt: new Date() } },
  );
  return matchedCount === 1;
}

/** Run `work` with all changes paused, for a database that has no snapshots. */
export async function withChangesPaused(work) {
  const lock = await acquireLock('backup');
  try {
    await lock.settle();
    return await work();
  } finally {
    lock.stopHeartbeat();
    await releaseLock(lock);
  }
}

// --- What open devices compare to find out that the data was replaced ---

let version = { value: null, readAt: 0 };

/** Store the result of a finished restore and give back its lock. */
export async function completeRestore({ lockId }, result) {
  await maintenance().updateOne(
    { _id: LAST_RESTORE },
    { $set: { restoreId: lockId, finishedAt: new Date(), ...result } },
    { upsert: true },
  );
  await maintenance().deleteOne({ _id: LOCK, lockId });
  version = { value: lockId, readAt: Date.now() };
}

export const readLastRestore = () => maintenance().findOne({ _id: LAST_RESTORE });

async function refreshVersion() {
  version = { ...version, readAt: Date.now() };
  const last = await readLastRestore();
  version = { value: last?.restoreId ?? 'none', readAt: Date.now() };
}

/** Middleware: name the restore that the data comes from, without delaying the answer. */
export function sendDataVersion(req, res, next) {
  if (isConnected() && Date.now() - version.readAt > VERSION_MAX_AGE_MS) {
    refreshVersion().catch(() => {});
  }
  if (version.value) res.set('X-Data-Version', version.value);
  next();
}
