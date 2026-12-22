import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';

let dummyHashPromise;

// No characters that look alike (0/o, 1/i/l), because these get read out and copied by hand.
const READABLE_CHARACTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

/** A random temporary password such as "k7mw-3xqp-n9ad". */
export function generateTemporaryPassword() {
  const group = () =>
    Array.from(
      { length: 4 },
      () => READABLE_CHARACTERS[randomInt(READABLE_CHARACTERS.length)],
    ).join('');
  return [group(), group(), group()].join('-');
}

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
