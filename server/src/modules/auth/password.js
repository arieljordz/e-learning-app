import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';

let dummyHashPromise;

export function hashPassword(plain, rounds = env.BCRYPT_ROUNDS) {
  return bcrypt.hash(plain, rounds);
}

/**
 * Compare a password with a hash. When the user does not exist, pass
 * `null` and a dummy hash is compared instead, so response timing does not
 * reveal which emails are registered.
 */
export async function verifyPassword(plain, hash) {
  if (!hash) {
    dummyHashPromise ??= bcrypt.hash('dummy-password-for-timing', env.BCRYPT_ROUNDS);
    await bcrypt.compare(plain, await dummyHashPromise);
    return false;
  }
  return bcrypt.compare(plain, hash);
}
