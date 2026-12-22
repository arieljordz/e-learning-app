import { describe, expect, it } from 'vitest';
import { gradeAttempt } from './grading.js';

const question = (questionId, points, correctOptionId = 'a') => ({
  questionId,
  points,
  correctOptionId,
});
const answer = (questionId, selectedOptionId) => ({ questionId, selectedOptionId });
const grade = (questionSnapshot, answers, passingScorePercent = 60) =>
  gradeAttempt({ questionSnapshot, answers, quizSnapshot: { passingScorePercent } });

describe('gradeAttempt', () => {
  it('adds up points and gives nothing for wrong or missing answers', () => {
    const result = grade(
      [question('q1', 3), question('q2', 2), question('q3', 5)],
      [answer('q1', 'a'), answer('q2', 'b')],
    );
    expect(result).toEqual({
      earnedPoints: 3,
      totalPoints: 10,
      percentage: 30,
      passed: false,
      correctCount: 1,
      answeredCount: 2,
      questionCount: 3,
    });
  });

  it('rounds to two decimals', () => {
    const questions = [question('q1', 1), question('q2', 1), question('q3', 1)];
    expect(grade(questions, [answer('q1', 'a')]).percentage).toBe(33.33);
    expect(grade(questions, [answer('q1', 'a'), answer('q2', 'a')]).percentage).toBe(66.67);
  });

  it('passes at exactly the passing score', () => {
    const questions = [question('q1', 1), question('q2', 1)];
    expect(grade(questions, [answer('q1', 'a')], 50).passed).toBe(true);
    expect(grade(questions, [answer('q1', 'a')], 51).passed).toBe(false);
    expect(grade(questions, [], 0).passed).toBe(true);
  });

  it.each([
    ['Carbon dioxide', 1],
    ['  carbon   DIOXIDE ', 1],
    ['plant’s air', 1],
    ['ＣＯ２', 1],
    ['carbon dioxid', 0],
    ['carbon-dioxide', 0],
    ['carbon dioxide gas', 0],
    ['.*', 0],
  ])('compares the typed answer "%s"', (text, correctCount) => {
    const typed = {
      questionId: 'q1',
      type: 'fill_blank',
      points: 1,
      acceptedAnswers: ['carbon dioxide', "Plant's air", 'CO2'],
    };
    expect(grade([typed], [{ questionId: 'q1', text }])).toMatchObject({
      correctCount,
      answeredCount: 1,
    });
  });

  it('handles no answers and zero points safely', () => {
    expect(grade([question('q1', 1)], undefined)).toMatchObject({ percentage: 0, passed: false });
    expect(grade([], [], 0)).toMatchObject({ totalPoints: 0, percentage: 0, passed: false });
  });
});
