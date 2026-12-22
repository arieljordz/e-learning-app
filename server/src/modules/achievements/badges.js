/**
 * Badges are worked out from finished attempts and never stored, so they always
 * agree with the results (P-46). `count` reads the progress towards `target`.
 */
const BADGES = [
  {
    id: 'first_quiz',
    name: 'First steps',
    description: 'Finish your first quiz.',
    target: 1,
    count: ({ finished }) => finished.size,
  },
  {
    id: 'finished_10',
    name: 'Explorer',
    description: 'Finish 10 different quizzes.',
    target: 10,
    count: ({ finished }) => finished.size,
  },
  {
    id: 'finished_25',
    name: 'Quiz master',
    description: 'Finish 25 different quizzes.',
    target: 25,
    count: ({ finished }) => finished.size,
  },
  {
    id: 'passed_5',
    name: 'On a roll',
    description: 'Pass 5 different quizzes.',
    target: 5,
    count: ({ passed }) => passed.size,
  },
  {
    id: 'comeback',
    name: 'Comeback',
    description: "Pass a quiz you didn't pass before.",
    target: 1,
    count: ({ comebacks }) => comebacks.size,
  },
  {
    id: 'perfect_1',
    name: 'Perfect score',
    description: 'Get 100% on a quiz.',
    target: 1,
    count: ({ perfect }) => perfect.size,
  },
  {
    id: 'perfect_5',
    name: 'Perfectionist',
    description: 'Get 100% on 5 different quizzes.',
    target: 5,
    count: ({ perfect }) => perfect.size,
  },
];

/** When the final score was known. */
export const completedAt = ({ gradedAt, submittedAt, expiresAt }) =>
  gradedAt ?? submittedAt ?? expiresAt;

/**
 * Every badge with the progress made and when it was earned.
 * @param {object[]} attempts one student's attempts with a final score, in any order
 */
export function evaluateBadges(attempts) {
  const state = {
    finished: new Set(),
    passed: new Set(),
    failed: new Set(),
    comebacks: new Set(),
    perfect: new Set(),
  };
  const earnedAt = new Map();

  const inOrder = [...attempts].sort((a, b) => completedAt(a) - completedAt(b));
  for (const attempt of inOrder) {
    const quizId = String(attempt.quizId);
    const { percentage, passed } = attempt.result;
    state.finished.add(quizId);
    if (percentage === 100) state.perfect.add(quizId);
    if (passed) {
      if (state.failed.has(quizId) && !state.passed.has(quizId)) state.comebacks.add(quizId);
      state.passed.add(quizId);
    } else {
      state.failed.add(quizId);
    }
    for (const { id, target, count } of BADGES) {
      if (!earnedAt.has(id) && count(state) >= target) earnedAt.set(id, completedAt(attempt));
    }
  }

  return BADGES.map(({ id, name, description, target, count }) => ({
    id,
    name,
    description,
    target,
    progress: Math.min(target, count(state)),
    earnedAt: earnedAt.get(id) ?? null,
  }));
}
