import { once } from 'node:events';
import { createGzip } from 'node:zlib';
import mongoose from 'mongoose';
import { USERS, collectionsFor } from './backupCollections.js';
import { APP_NAME, COMMAND_LIMITS, FORMAT_VERSION, toLine, writeLine } from './backupFormat.js';
import { withChangesPaused } from './maintenance.js';

const NOT_ADMIN = { role: { $ne: 'admin' } };

/** Snapshots need a replica set (Atlas always is one) with MongoDB 5 or later. */
async function supportsSnapshots() {
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  return Boolean(hello.setName) && hello.maxWireVersion >= 13;
}

async function writeRecords(output, { full, session, signal }) {
  const { db } = mongoose.connection;
  const admins = full
    ? []
    : await db
        .collection(USERS)
        .find({ role: 'admin' }, { session, projection: { _id: 1 } })
        .toArray();
  const header = {
    app: APP_NAME,
    version: FORMAT_VERSION,
    createdAt: new Date().toISOString(),
    full,
    // Only their ids, to recognize what they own.
    admins: admins.map(({ _id }) => _id.toHexString()),
  };
  await writeLine(output, `${JSON.stringify(header)}\n`, signal);

  const counts = {};
  for (const { name } of collectionsFor({ full })) {
    counts[name] = 0;
    // promoteValues: false keeps the difference between 1 and 1.0, as stored.
    const cursor = db.collection(name).find(name === USERS && !full ? NOT_ADMIN : {}, {
      session,
      promoteValues: false,
      batchSize: 200,
      sort: { _id: 1 },
    });
    try {
      for await (const record of cursor) {
        const line = toLine([name, record]);
        if (Buffer.byteLength(line) > COMMAND_LIMITS.maxLineBytes) {
          throw new Error(`A record in ${name} is too large to back up`);
        }
        await writeLine(output, line, signal);
        counts[name] += 1;
      }
    } finally {
      await cursor.close();
    }
  }
  return counts;
}

/**
 * Write a gzipped backup to `destination`, one record at a time. All records come
 * from the same moment: a database snapshot or, where that isn't possible, a
 * pause in all changes. On failure `destination` is destroyed without the end
 * of the gzip data, so an incomplete file can't pass for a whole one.
 *
 * @param {import('node:stream').Writable} destination
 * @param {{ full?: boolean }} options `full` adds admin accounts and the activity log
 * @returns {Promise<Record<string, number>>} records per collection
 */
export async function writeBackup(destination, { full = false } = {}) {
  const gzip = createGzip();
  const stopped = new AbortController();
  const stop = (error) => stopped.abort(error ?? new Error('The receiver stopped the backup'));
  gzip.on('error', stop);
  destination.on('error', stop);
  destination.on('close', stop);
  gzip.pipe(destination);
  const { signal } = stopped;

  try {
    let counts;
    if (await supportsSnapshots()) {
      const session = mongoose.connection.getClient().startSession({ snapshot: true });
      try {
        counts = await writeRecords(gzip, { full, session, signal });
      } finally {
        await session.endSession();
      }
    } else {
      counts = await withChangesPaused(() => writeRecords(gzip, { full, signal }));
    }
    const finished = once(destination, 'finish', { signal });
    gzip.end();
    await finished;
    return counts;
  } catch (error) {
    gzip.unpipe(destination);
    gzip.destroy();
    destination.destroy();
    throw error;
  }
}

/** How many records each collection has now, not counting admin accounts. */
export async function countRecords() {
  const entries = await Promise.all(
    collectionsFor({ full: false }).map(async ({ name, model }) => [
      name,
      await model.countDocuments(name === USERS ? NOT_ADMIN : {}),
    ]),
  );
  return Object.fromEntries(entries);
}
