import { expect, it } from 'vitest';
import { subjectTheme } from './subjectTheme.js';

it('matches common subjects and keeps the others stable', () => {
  expect(subjectTheme('Mathematics 7').color).toBe('violet');
  expect(subjectTheme('General Science').color).toBe('green');
  expect(subjectTheme('Music')).toBe(subjectTheme('music'));
  expect(subjectTheme(undefined).path).toBeTruthy();
});
