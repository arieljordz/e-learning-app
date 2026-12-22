import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { Attempt } from '../attempts/attempt.model.js';
import { Class } from '../classes/class.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { User } from '../users/user.model.js';
import { evaluateBadges } from './badges.js';

const app = createApp();
const API = '/api/v1';
const ID = (n) => String(n).padStart(24, '0');

const scored = (quiz, percentage, day, fields = {}) => ({
  quizId: ID(quiz),
  submittedAt: new Date(Date.UTC(2026, 0, day)),
  result: { percentage, passed: percentage >= 60 },
  ...fields,
});
const badge = (attempts, id) => evaluateBadges(attempts).find((item) => item.id === id);

describe('evaluateBadges', () => {
  it('starts at zero', () => {
    expect(evaluateBadges([]).every((item) => item.progress === 0 && !item.earnedAt)).toBe(true);
  });

  it('counts quizzes, not attempts, and dates each badge', () => {
    const attempts = [scored(1, 100, 3), scored(1, 100, 4), scored(2, 40, 1)];
    expect(badge(attempts, 'finished_10').progress).toBe(2);
    expect(badge(attempts, 'perfect_5').progress).toBe(1);
    expect(badge(attempts, 'first_quiz').earnedAt).toEqual(new Date(Date.UTC(2026, 0, 1)));
    expect(badge(attempts, 'perfect_1').earnedAt).toEqual(new Date(Date.UTC(2026, 0, 3)));
  });

  it('gives a comeback only for passing after failing', () => {
    expect(badge([scored(1, 90, 1), scored(1, 20, 2), scored(1, 90, 3)], 'comeback').progress).toBe(
      0,
    );
    expect(badge([scored(1, 90, 2), scored(1, 20, 1)], 'comeback').progress).toBe(1);
  });

  it('uses the time of grading, and never shows more than the target', () => {
    const gradedAt = new Date(Date.UTC(2026, 1, 1));
    expect(badge([scored(1, 80, 1, { gradedAt })], 'first_quiz').earnedAt).toEqual(gradedAt);
    const many = Array.from({ length: 12 }, (_, index) => scored(index + 1, 70, index + 1));
    expect(badge(many, 'finished_10').progress).toBe(10);
  });
});

describe('points and leaderboards', () => {
  useTestDatabase();

  let teacher;
  let otherTeacher;
  let ana;
  let ben;
  let carla;
  let item;
  let quizId;
  let number = 0;

  const addQuiz = async (owner) =>
    (
      await Quiz.create({
        lessonId: ID(1),
        teacherId: owner.user._id,
        title: 'Quiz',
        durationSeconds: 60,
        passingScorePercent: 60,
        maxAttempts: 9,
      })
    )._id;

  const addResult = (who, quiz, percentage) => {
    number += 1;
    return Attempt.create({
      studentId: who.user._id,
      quizId: quiz,
      attemptNumber: number,
      status: 'submitted',
      startedAt: new Date(),
      expiresAt: new Date(),
      submittedAt: new Date(),
      quizSnapshot: { title: 'Quiz', passingScorePercent: 60, showAnswersAfterSubmit: false },
      questionSnapshot: [],
      result: {
        earnedPoints: 0,
        totalPoints: 1,
        percentage,
        passed: percentage === null ? null : percentage >= 60,
        needsGrading: percentage === null,
        correctCount: 0,
        answeredCount: 0,
        questionCount: 0,
      },
    });
  };

  const share = (who, showOnLeaderboards = true) =>
    who.agent.patch(`${API}/users/me`).send({ showOnLeaderboards });
  const board = (who) => who.agent.get(`${API}/classes/${item.id}/leaderboard`);
  const entries = async (who) =>
    (await board(who)).body.data.leaderboard.entries.map((e) => [e.rank, e.name, e.points]);

  beforeEach(async () => {
    [teacher, otherTeacher, ana, ben, carla] = await Promise.all([
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { role: 'teacher' }),
      signInAs(app, { firstName: 'Ana', lastName: 'Cruz' }),
      signInAs(app, { firstName: 'Ben', lastName: 'Diaz' }),
      signInAs(app, { firstName: 'Carla', lastName: 'Santos' }),
    ]);
    item = await Class.create({
      name: 'Grade 7',
      teacherId: teacher.user._id,
      studentIds: [ana, ben, carla].map(({ user }) => user._id),
      hasLeaderboard: true,
    });
    quizId = await addQuiz(teacher);
  });

  it('adds up the best score of each quiz for the student only', async () => {
    await addResult(ana, quizId, 40);
    await addResult(ana, quizId, 83.33);
    await addResult(ana, await addQuiz(teacher), 100);
    await addResult(ana, await addQuiz(teacher), null);
    await addResult(ben, quizId, 100);
    const res = await ana.agent.get(`${API}/achievements`);
    expect(res.status).toBe(200);
    expect(res.body.data.achievements).toMatchObject({
      points: 183,
      quizCount: 2,
      leaderboards: [{ id: item.id, name: 'Grade 7', section: '' }],
      showOnLeaderboards: false,
    });
    const earned = res.body.data.achievements.badges.filter(({ earnedAt }) => earnedAt);
    expect(earned.map(({ id }) => id)).toEqual(['first_quiz', 'comeback', 'perfect_1']);
    expect((await teacher.agent.get(`${API}/achievements`)).status).toBe(403);
  });

  it('shows only students who chose to be shown, and only to them', async () => {
    await addResult(ana, quizId, 90);
    await addResult(ben, quizId, 100);
    await share(ana);

    const hidden = (await board(ben)).body.data.leaderboard;
    expect(hidden).toMatchObject({ isShown: false, entries: [], ownPoints: 100, shownCount: null });
    expect(JSON.stringify(hidden)).not.toContain('Ana');
    expect(await entries(ana)).toEqual([[1, 'Ana Cruz', 90]]);
    // The teacher sees the same names as the students.
    expect(await entries(teacher)).toEqual([[1, 'Ana Cruz', 90]]);

    await share(ben);
    expect(await entries(ana)).toEqual([
      [1, 'Ben Diaz', 100],
      [2, 'Ana Cruz', 90],
    ]);
    const res = await board(ana);
    expect(res.text).not.toMatch(new RegExp(`${ben.user.id}|@`));
    expect(res.body.data.leaderboard.entries[1].isMe).toBe(true);

    await share(ben, false);
    expect(await entries(ana)).toEqual([[1, 'Ana Cruz', 90]]);
  });

  it("shares a place for equal points and ignores other teachers' quizzes", async () => {
    await Promise.all([ana, ben, carla].map((who) => share(who)));
    await addResult(ana, quizId, 80);
    await addResult(ben, quizId, 80);
    await addResult(carla, quizId, 10);
    await addResult(carla, await addQuiz(otherTeacher), 100);
    expect(await entries(carla)).toEqual([
      [1, 'Ana Cruz', 80],
      [1, 'Ben Diaz', 80],
      [3, 'Carla Santos', 10],
    ]);
  });

  it('shows students the top 10 and themselves', async () => {
    await share(carla);
    const others = await User.insertMany(
      Array.from({ length: 12 }, (_, index) => ({
        firstName: `S${index}`,
        lastName: 'X',
        email: `s${index}@example.test`,
        role: 'student',
        passwordHash: 'x',
        showOnLeaderboards: true,
      })),
    );
    await Class.updateOne({ _id: item._id }, { $push: { studentIds: { $each: others } } });
    for (const user of others) await addResult({ user }, quizId, 50);
    const list = await entries(carla);
    expect(list).toHaveLength(11);
    expect(list.at(-1)).toEqual([13, 'Carla Santos', 0]);
    expect(await entries(teacher)).toHaveLength(13);
  });

  it('is off until the teacher turns it on, and closed to outsiders', async () => {
    const created = await teacher.agent.post(`${API}/classes`).send({ name: 'New' });
    expect(created.body.data.class.hasLeaderboard).toBe(false);
    expect((await board(otherTeacher)).status).toBe(404);
    expect((await board(await signInAs(app))).status).toBe(404);

    const off = await teacher.agent
      .patch(`${API}/classes/${item.id}`)
      .send({ hasLeaderboard: false });
    expect(off.body.data.class.hasLeaderboard).toBe(false);
    expect((await board(ana)).status).toBe(404);
    expect((await board(teacher)).status).toBe(200);
    const { achievements } = (await ana.agent.get(`${API}/achievements`)).body.data;
    expect(achievements.leaderboards).toEqual([]);
  });

  it('works with classes and users from before leaderboards', async () => {
    await Class.collection.updateMany({}, { $unset: { hasLeaderboard: '' } });
    await User.collection.updateMany({}, { $unset: { showOnLeaderboards: '' } });
    expect((await board(teacher)).body.data.leaderboard).toMatchObject({
      hasLeaderboard: false,
      entries: [],
    });
    const me = await ana.agent.get(`${API}/auth/me`);
    expect(me.body.data.user.showOnLeaderboards).toBe(false);
  });
});
