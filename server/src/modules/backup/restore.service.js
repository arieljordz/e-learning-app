import mongoose from 'mongoose';
import { logger } from '../../config/logger.js';
import { recordAudit } from '../audit/audit.service.js';
import { Session } from '../auth/session.model.js';
import { User } from '../users/user.model.js';
import { USERS, collectionsFor } from './backupCollections.js';
import { checkBackup } from './backupCheck.js';
import { invalidBackup } from './backupFormat.js';
import {
  STALE_MS,
  completeRestore,
  isStale,
  keepAlive,
  markReady,
  readLock,
  releaseLock,
  takeOverLock,
} from './maintenance.js';
import { createPreparer } from './restoreRecords.js';

const { calculateObjectSize } = mongoose.mongo.BSON;

const STAGED_NAME = /^__restore_([a-f\d]{24})_/;
const stagedName = (lockId, name) => `__restore_${lockId}_${name}`;

const BATCH_RECORDS = 500;
const BATCH_BYTES = 4 * 1024 * 1024;
const NAMESPACE_NOT_FOUND = 26;
const MAX_RETRY_MS = 30_000;

const database = () => mongoose.connection.db;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Index options without what the database adds by itself. */
const withoutInternals = (options) =>
  Object.fromEntries(
    Object.entries(options).filter(([name]) => !['v', 'ns', 'background'].includes(name)),
  );

/** Repeat until the database answers: giving up halfway would leave things unclear. */
async function untilDone(what, work) {
  for (let delay = 1_000; ; delay = Math.min(delay * 2, MAX_RETRY_MS)) {
    try {
      return await work();
    } catch (error) {
      logger.error({ name: error.name, code: error.code }, `${what} failed; retrying`);
      await sleep(delay);
    }
  }
}

/** Indexes of the real collection, plus any of the model that it lacks. */
async function indexesFor({ name, model }) {
  const existing = await database()
    .collection(name)
    .listIndexes()
    .toArray()
    .catch((error) => {
      if (error.code === NAMESPACE_NOT_FOUND) return [];
      throw error;
    });
  const indexes = existing
    .filter((index) => index.name !== '_id_')
    .map(({ key, ...options }) => [key, withoutInternals(options)]);
  const known = new Set(indexes.map(([key, options]) => JSON.stringify([key, options.name])));
  for (const [key, options] of model.schema.indexes()) {
    const indexName = options.name ?? Object.entries(key).flat().join('_');
    if (known.has(JSON.stringify([key, indexName]))) continue;
    indexes.push([key, { ...withoutInternals(options), name: indexName }]);
  }
  return indexes;
}

/** The swap depends on this, so find out before the work if the database refuses it. */
async function tryRename(lockId) {
  const [from, to] = [stagedName(lockId, 'test_a'), stagedName(lockId, 'test_b')];
  await database().createCollection(from);
  await database().createCollection(to);
  await database().collection(from).rename(to, { dropTarget: true });
  await database().dropCollection(to);
}

/** Collects records and inserts them in batches, in the order of the file. */
class StagingWriter {
  constructor(lockId) {
    this.lockId = lockId;
    this.batch = [];
    this.bytes = 0;
    this.collection = null;
  }

  async add(collection, record) {
    if (this.collection !== collection) await this.flush();
    this.collection = collection;
    this.batch.push(record);
    this.bytes += calculateObjectSize(record);
    if (this.batch.length >= BATCH_RECORDS || this.bytes >= BATCH_BYTES) await this.flush();
  }

  async flush() {
    if (this.batch.length === 0) return;
    const { batch, collection } = this;
    this.batch = [];
    this.bytes = 0;
    try {
      await database().collection(stagedName(this.lockId, collection.name)).insertMany(batch);
    } catch (error) {
      if (error.code === 11000) {
        throw invalidBackup(`The backup has duplicate records (${collection.label}).`);
      }
      throw error;
    }
  }
}

/**
 * Check the file and load it into collections beside the real ones, with their
 * indexes. The real data isn't touched.
 * @param {(header: object) => Promise<{ kept: object[], ownerId: unknown }>} options.accounts
 *   the accounts to keep as they are, and who owns what has no owner
 */
export async function loadStaging(lockId, file, { accounts, ...checkOptions }) {
  await tryRename(lockId);
  const writer = new StagingWriter(lockId);
  let prepare;
  const { header, counts } = await checkBackup(file, {
    ...checkOptions,
    async onHeader(fileHeader) {
      const { kept, ownerId } = await accounts(fileHeader);
      prepare = createPreparer(fileHeader, { kept, ownerId });
      for (const collection of collectionsFor(fileHeader)) {
        const staged = await database().createCollection(stagedName(lockId, collection.name));
        for (const [key, options] of await indexesFor(collection)) {
          await staged.createIndex(key, options);
        }
      }
      if (kept.length > 0) {
        await database().collection(stagedName(lockId, USERS)).insertMany(kept);
      }
    },
    async onRecord(collection, record) {
      const prepared = prepare(collection, record);
      if (prepared) await writer.add(collection, prepared);
    },
  });
  await writer.flush();
  return { counts, collections: collectionsFor(header).map(({ name }) => name), header };
}

/** Put loaded collections in place of the real ones. Safe to repeat. */
export async function swapCollections({ lockId, collections }) {
  for (const name of collections) {
    try {
      await database().collection(stagedName(lockId, name)).rename(name, { dropTarget: true });
    } catch (error) {
      // Already in place: this step was done before the server stopped.
      if (error.code !== NAMESPACE_NOT_FOUND) throw error;
    }
  }
}

/** Everything after the 'ready' mark. Safe to repeat. */
async function finishRestore(lock) {
  await swapCollections(lock);
  // Admin accounts were not replaced, so they stay signed in.
  const admins = await User.distinct('_id', { role: 'admin' });
  await Session.deleteMany({ userId: { $nin: admins } });
  await recordAudit({
    actorId: lock.actorId ?? null,
    action: 'backup.restored',
    metadata: { backupCreatedAt: lock.backupCreatedAt },
    ip: lock.ip,
  });
  await completeRestore(lock, { counts: lock.counts, backupCreatedAt: lock.backupCreatedAt });
}

/** Drop loaded collections that no restore will use. Resolves to how many. */
export async function dropAbandonedStaging() {
  const found = await database().listCollections({}, { nameOnly: true }).toArray();
  // Read after the list: whatever a new restore had loaded by then is recognized.
  const lock = await readLock();
  const abandoned = found.filter(({ name }) => {
    const lockId = STAGED_NAME.exec(name)?.[1];
    return lockId && lockId !== lock?.lockId;
  });
  for (const { name } of abandoned) await database().dropCollection(name);
  return abandoned.length;
}

/**
 * Replace all data with that of a backup, or change nothing. Needs the lock.
 * Throws only while nothing was changed.
 */
export async function runRestore(lock, file, { onSwap = () => {}, ...options }) {
  let ready = null;
  try {
    try {
      await lock.settle();
      const { counts, collections, header } = await loadStaging(lock.lockId, file, options);
      ready = { counts, collections, backupCreatedAt: header.createdAt };
      await markReady(lock, ready);
    } catch (error) {
      // The mark may have been stored although its confirmation got lost.
      const undone = await untilDone(
        'Undoing a restore',
        async () => (await releaseLock(lock)) || (await readLock())?.lockId !== lock.lockId,
      );
      if (undone) {
        await dropAbandonedStaging().catch((dropError) =>
          logger.warn({ code: dropError.code }, 'Could not remove temporary collections yet'),
        );
        throw error;
      }
    }

    onSwap();
    await untilDone('Finishing a restore', () => finishRestore({ ...lock, ...ready }));
    return ready;
  } finally {
    lock.stopHeartbeat();
  }
}

/**
 * Call at startup, before accepting requests: finish a restore that was marked
 * ready, and remove what an unfinished one left behind.
 */
export async function recoverRestore({ pollMs = 1_000 } = {}) {
  for (;;) {
    const lock = await readLock();
    if (!lock) break;
    if (!isStale(lock)) {
      if (lock.phase !== 'ready') {
        // Another server may be busy with it, or it was this one before it restarted.
        setTimeout(() => {
          recoverRestore().catch((error) =>
            logger.error({ code: error.code }, 'Cleaning up after a restore failed'),
          );
        }, STALE_MS + 1_000).unref();
        return;
      }
      await sleep(pollMs);
      continue;
    }
    if (!(await takeOverLock(lock))) continue;
    if (lock.phase === 'ready') {
      logger.warn('Finishing a restore that was interrupted');
      const stopHeartbeat = keepAlive(lock.lockId);
      try {
        await finishRestore(lock);
      } finally {
        stopHeartbeat();
      }
    } else {
      logger.warn('Removing a restore that was interrupted before it changed anything');
      await releaseLock(lock);
    }
  }
  await dropAbandonedStaging();
}
