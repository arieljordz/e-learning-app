import mongoose from 'mongoose';
import { BACKUP_COLLECTIONS, USERS, collectionsFor } from './backupCollections.js';
import { APP_NAME, FORMAT_VERSION, invalidBackup, parseLine, readLines } from './backupFormat.js';
import { UPGRADES, upgradeRecord } from './backupUpgrades.js';
import { fillDefaults, findProblem, isPlainObject } from './recordSchema.js';

const { ObjectId } = mongoose.mongo.BSON;
const HEX_ID = /^[a-f\d]{24}$/;

/** Ids take much less memory this way, which matters with a million of them. */
const compact = (hex) => Buffer.from(hex, 'hex').toString('latin1');

function readHeader(text, formatVersion) {
  const notOurs = () => invalidBackup('This is not a backup of this app.');
  let header;
  try {
    header = JSON.parse(text);
  } catch {
    throw notOurs();
  }
  if (!isPlainObject(header) || typeof header.app !== 'string') throw notOurs();
  if (header.app !== APP_NAME) throw invalidBackup('This is a backup of a different app.');
  if (!Number.isInteger(header.version) || header.version < 1) throw notOurs();
  if (header.version > formatVersion) {
    throw invalidBackup(
      'This backup was made by a newer version of the app. Update the app, then try again.',
    );
  }
  const createdAt = new Date(header.createdAt);
  const admins = header.admins ?? [];
  if (
    typeof header.createdAt !== 'string' ||
    Number.isNaN(createdAt.getTime()) ||
    !Array.isArray(admins) ||
    !admins.every((id) => typeof id === 'string' && HEX_ID.test(id))
  ) {
    throw invalidBackup('The first line of this backup is damaged.');
  }
  return { version: header.version, createdAt, full: header.full === true, admins };
}

/** Looks for duplicates and for references to records that are not in the file. */
class RelationChecker {
  constructor({ admins }) {
    this.ids = new Map(BACKUP_COLLECTIONS.map(({ name }) => [name, new Set()]));
    this.uniqueValues = new Map();
    // Admin accounts are not in a downloaded backup, but own some of its records.
    this.admins = new Set(admins.map(compact));
    this.creators = new Set();
  }

  exists(name, id) {
    return this.ids.get(name).has(id) || (name === USERS && this.admins.has(id));
  }

  /** @returns {string | null} what is wrong */
  check({ name, references, unique }, record) {
    const id = compact(record._id.toHexString());
    if (this.exists(name, id)) return 'is in the file twice';
    this.ids.get(name).add(id);

    for (const [index, valueOf] of unique.entries()) {
      const value = valueOf(record);
      if (value === null) continue;
      const rule = `${name}.${index}`;
      const values = this.uniqueValues.get(rule) ?? new Set();
      if (values.has(value)) return 'is a duplicate of another record';
      this.uniqueValues.set(rule, values.add(value));
    }

    for (const [field, target] of Object.entries(references)) {
      for (const reference of [record[field] ?? []].flat()) {
        const wanted = compact(reference.toHexString());
        // An account may have been created by one that comes later in the file.
        if (target === name) this.creators.add(wanted);
        else if (!this.exists(target, wanted)) return `refers to a missing record (${field})`;
      }
    }
    return null;
  }

  /** Call at the end: these references could not be checked before. */
  hasMissingCreator() {
    return [...this.creators].some((id) => !this.exists(USERS, id));
  }
}

/**
 * Read a backup file from start to end and check everything in it. Each valid
 * record goes to `onRecord(collection, record)`. Nothing is written here.
 * Messages name the line and field but never show what the file contains.
 *
 * @returns {Promise<{ header: object, counts: Record<string, number> }>}
 */
export async function checkBackup(
  file,
  {
    limits,
    onRead,
    onHeader = () => {},
    onRecord = () => {},
    formatVersion = FORMAT_VERSION,
    upgrades = UPGRADES,
  },
) {
  let header = null;
  let collections;
  let relations;
  let counts;
  let position = 0;
  let line = 0;
  let total = 0;

  for await (const text of readLines(file, limits, onRead)) {
    line += 1;
    if (!header) {
      header = readHeader(text, formatVersion);
      collections = collectionsFor(header);
      counts = Object.fromEntries(collections.map(({ name }) => [name, 0]));
      relations = new RelationChecker(header);
      await onHeader(header);
      continue;
    }

    const entry = parseLine(text);
    if (!Array.isArray(entry) || entry.length !== 2 || !isPlainObject(entry[1])) {
      throw invalidBackup(`Line ${line} of this backup is not a record.`);
    }
    const name = entry[0];
    const index = collections.findIndex((collection) => collection.name === name);
    if (index === -1) {
      throw invalidBackup(`Line ${line} belongs to a table this app does not have.`);
    }
    if (index < position) throw invalidBackup(`Line ${line} is not in its place in this backup.`);
    position = index;
    const collection = collections[index];
    const { schema } = collection.model;
    const problem = (what) => invalidBackup(`Line ${line} (${collection.label}) ${what}.`);

    let record = entry[1];
    if (header.version < formatVersion) {
      try {
        const versions = { from: header.version, to: formatVersion, upgrades };
        record = upgradeRecord(name, record, versions);
        fillDefaults(schema, record);
      } catch {
        throw problem('could not be updated from an older version');
      }
    }
    const field = record._id instanceof ObjectId ? findProblem(schema, record) : '_id';
    if (field) throw problem(`has a missing or invalid value in "${field}"`);
    if (name === USERS && record.role === 'admin' && !header.full) {
      throw problem('is an admin account, which a downloaded backup never has');
    }
    const broken = relations.check(collection, record);
    if (broken) throw problem(broken);

    counts[name] += 1;
    total += 1;
    await onRecord(collection, record);
  }

  if (!header) throw invalidBackup('This file is empty.');
  if (total === 0) throw invalidBackup('This backup has no records in it.');
  if (relations.hasMissingCreator()) {
    throw invalidBackup('An account in this backup refers to a missing record (createdBy).');
  }
  return { header, counts };
}
