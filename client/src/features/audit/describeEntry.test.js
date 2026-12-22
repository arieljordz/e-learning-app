import { describe, expect, it } from 'vitest';
import { describeEntry } from './describeEntry.js';

const actor = { id: '1', name: 'Ada Admin', email: 'ada@example.test' };

describe('describeEntry', () => {
  it('names the actor and the created account', () => {
    expect(
      describeEntry({
        action: 'user.created',
        actor,
        metadata: { email: 'new@example.test', role: 'teacher' },
      }),
    ).toBe('Ada Admin (ada@example.test) · created new@example.test (teacher)');
  });

  it('labels accounts created by the setup script', () => {
    expect(
      describeEntry({
        action: 'user.created',
        actor: null,
        metadata: { email: 'a@x.test', role: 'admin' },
      }),
    ).toBe('System (setup script) · created a@x.test (admin)');
  });

  it('shows the email used in a failed sign-in for an unknown account', () => {
    expect(
      describeEntry({
        action: 'auth.login_failed',
        actor: null,
        metadata: { email: 'ghost@x.test' },
      }),
    ).toBe('Unknown account · email used: ghost@x.test');
  });

  it('names the lesson or subject an event is about', () => {
    expect(describeEntry({ action: 'lesson.published', actor, metadata: { title: 'Cells' } })).toBe(
      'Ada Admin (ada@example.test) · Cells',
    );
  });

  it('falls back to the actor alone', () => {
    expect(describeEntry({ action: 'auth.login', actor, metadata: {} })).toBe(
      'Ada Admin (ada@example.test)',
    );
  });
});
