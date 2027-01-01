import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { PassThrough } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import mongoose from 'mongoose';
import { AppError } from '../../utils/AppError.js';

const { EJSON } = mongoose.mongo.BSON;

export const APP_NAME = 'e-learning-app';

/**
 * Raise this when stored data changes shape, and add the step that updates an
 * older record to UPGRADES in backupUpgrades.js.
 */
export const FORMAT_VERSION = 1;

const MB = 1024 * 1024;
/** The proxy in front of the live site refuses more than 100 MB. */
export const MAX_UPLOAD_BYTES = 50 * MB;
/** For files that are uploaded. The server command allows more. */
export const WEB_LIMITS = Object.freeze({ maxLineBytes: 16 * MB, maxTotalBytes: 500 * MB });
export const COMMAND_LIMITS = Object.freeze({ maxLineBytes: 16 * MB, maxTotalBytes: 10_240 * MB });

export const invalidBackup = (message) =>
  new AppError(message, { statusCode: 400, code: 'INVALID_BACKUP' });

const damaged = () =>
  invalidBackup('This backup file is damaged or cut off. Use another copy of it.');

/** Keeps every database type: dates, ids, whole numbers, decimals, and binary data. */
export const toLine = (value) => `${EJSON.stringify(value, { relaxed: false })}\n`;

/** Write to a stream at the speed its reader can take. */
export async function writeLine(stream, line, signal) {
  signal?.throwIfAborted();
  if (!stream.write(line)) await once(stream, 'drain', { signal });
}

const NEWLINE = 0x0a;

/**
 * Yield the lines of a gzipped file one by one, without ever holding more than one
 * line and one chunk in memory. `onRead(bytes)` reports compressed bytes read.
 */
export async function* readLines(file, { maxLineBytes, maxTotalBytes }, onRead = () => {}) {
  const source = createReadStream(file);
  const output = new PassThrough();
  let compressed = 0;
  source.on('data', (chunk) => {
    compressed += chunk.length;
    onRead(compressed);
  });
  // A damaged or cut-off file makes the pipeline fail, which also ends `output`.
  const unzipping = pipeline(source, createGunzip(), output);
  unzipping.catch(() => {});

  const decoder = new TextDecoder('utf-8', { fatal: true });
  let parts = [];
  let lineBytes = 0;
  let total = 0;

  try {
    for await (const chunk of output) {
      total += chunk.length;
      if (total > maxTotalBytes) {
        throw invalidBackup(
          `This backup is too large: more than ${Math.round(maxTotalBytes / MB)} MB unzipped.`,
        );
      }
      let start = 0;
      while (start < chunk.length) {
        const newline = chunk.indexOf(NEWLINE, start);
        const end = newline === -1 ? chunk.length : newline;
        lineBytes += end - start;
        if (lineBytes > maxLineBytes) {
          throw invalidBackup(
            `This file has a line longer than ${Math.round(maxLineBytes / MB)} MB, which a backup never has.`,
          );
        }
        parts.push(chunk.subarray(start, end));
        if (newline === -1) break;
        const text = decoder.decode(Buffer.concat(parts));
        parts = [];
        lineBytes = 0;
        start = newline + 1;
        yield text;
      }
    }
    await unzipping;
  } catch (error) {
    // A disk error (they have a syscall) is not the file's fault.
    if (error instanceof AppError || error?.syscall) throw error;
    throw damaged();
  } finally {
    source.destroy();
    output.destroy();
  }
  // Every line of a backup ends with a line break.
  if (lineBytes > 0) throw damaged();
}

export function parseLine(text) {
  try {
    return EJSON.parse(text, { relaxed: false });
  } catch {
    throw damaged();
  }
}
