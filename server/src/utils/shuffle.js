import { randomInt } from 'node:crypto';

/** A copy of the list in random order; every order is equally likely (Fisher-Yates). */
export function shuffle(items) {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last -= 1) {
    const pick = randomInt(last + 1);
    [result[last], result[pick]] = [result[pick], result[last]];
  }
  return result;
}
