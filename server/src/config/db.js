import mongoose from 'mongoose';
import { logger } from './logger.js';

mongoose.set('strictQuery', true);

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Connect to MongoDB, retrying with linear backoff.
 * @param {string} uri
 * @param {{ retries?: number, retryDelayMs?: number }} [options]
 */
export async function connectDatabase(uri, { retries = 5, retryDelayMs = 2000 } = {}) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      logger.info({ host: mongoose.connection.host }, 'MongoDB connected');
      return mongoose.connection;
    } catch (error) {
      logger.warn({ attempt, retries, err: error.message }, 'MongoDB connection attempt failed');
      if (attempt === retries) throw error;
      await sleep(retryDelayMs * attempt);
    }
  }
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

/** @returns {'disconnected' | 'connected' | 'connecting' | 'disconnecting'} */
export function getDatabaseState() {
  return READY_STATES[mongoose.connection.readyState] ?? 'disconnected';
}

/** Round-trip ping to the database; resolves false instead of throwing. */
export async function pingDatabase() {
  if (mongoose.connection.readyState !== 1) return false;
  try {
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}
