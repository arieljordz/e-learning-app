import { describe, expect, it } from 'vitest';
import { shuffle } from './shuffle.js';

describe('shuffle', () => {
  it('keeps every item and leaves the original alone', () => {
    const items = Array.from({ length: 50 }, (_, index) => index);
    const original = [...items];
    const result = shuffle(items);
    expect(items).toEqual(original);
    expect(result).not.toEqual(original);
    expect(result.toSorted((a, b) => a - b)).toEqual(original);
  });

  it('can produce every order, including the original', () => {
    const orders = new Set(Array.from({ length: 1000 }, () => shuffle(['a', 'b', 'c']).join('')));
    expect(orders.size).toBe(6);
  });

  it('handles empty and single-item lists', () => {
    expect(shuffle([])).toEqual([]);
    expect(shuffle(['a'])).toEqual(['a']);
  });
});
