import { gunzipSync, gzipSync } from 'node:zlib';
import mongoose from 'mongoose';
import { Attempt } from '../modules/attempts/attempt.model.js';
import { AttemptAllowance } from '../modules/attempts/attemptAllowance.model.js';
import { BACKUP_COLLECTIONS } from '../modules/backup/backupCollections.js';
import { Class } from '../modules/classes/class.model.js';
import { Lesson } from '../modules/lessons/lesson.model.js';
import { Notification } from '../modules/notifications/notification.model.js';
import { QuestionBank } from '../modules/questionBanks/questionBank.model.js';
import { Quiz } from '../modules/quizzes/quiz.model.js';
import { Subject } from '../modules/subjects/subject.model.js';
import { createTestUser } from './helpers.js';

const { EJSON, Double } = mongoose.mongo.BSON;

const QUESTIONS = [
  {
    type: 'multiple_choice',
    prompt: 'Which planet is closest to the Sun? 🪐 "quoted"\nsecond line',
    options: [
      { id: 'a', text: 'Venus' },
      { id: 'b', text: 'Mercury' },
    ],
    correctOptionId: 'b',
    points: 2,
    explanation: 'Ñandú',
  },
  { type: 'fill_blank', prompt: 'H2O is …', options: [], acceptedAnswers: ['water'], points: 1 },
  { type: 'essay', prompt: 'Describe the Sun.', options: [], points: 5 },
];

const snapshotOf = (quiz, questions = quiz.questions) => ({
  quizSnapshot: { title: quiz.title, passingScorePercent: 60, showAnswersAfterSubmit: true },
  questionSnapshot: questions.map(({ _id, ...question }) => ({ ...question, questionId: _id })),
});

/** A small school with something in every collection. `admin` owns some content. */
export async function seedSchool(admin) {
  const teacher = await createTestUser({
    email: 'tess@school.test',
    role: 'teacher',
    createdBy: admin._id,
  });
  const student = await createTestUser({ email: 'sam@school.test', createdBy: teacher._id });
  const other = await createTestUser({ email: 'olga@school.test', mustChangePassword: true });
  const subject = await Subject.create({ name: 'Science', createdBy: admin._id });
  await Subject.create({ name: 'science', createdBy: teacher._id, isArchived: true });
  const group = await Class.create({
    name: 'Grade 7',
    section: 'A',
    teacherId: teacher._id,
    studentIds: [student._id, other._id],
  });
  const lesson = await Lesson.create({
    title: 'The Sun',
    content: '<p>The Sun is a <strong>star</strong>.</p>',
    subjectId: subject._id,
    teacherId: teacher._id,
    classIds: [group._id],
    status: 'published',
    publishedAt: new Date('2026-12-01T08:00:00.123Z'),
  });
  await Lesson.create({ title: 'By the admin', subjectId: subject._id, teacherId: admin._id });
  const quizDocument = await Quiz.create({
    lessonId: lesson._id,
    teacherId: teacher._id,
    title: 'Sun quiz',
    durationSeconds: 600,
    passingScorePercent: 60,
    maxAttempts: 2,
    questions: QUESTIONS,
    status: 'published',
  });
  const quiz = quizDocument.toObject();
  await QuestionBank.create({ title: 'Bank', teacherId: teacher._id, questions: QUESTIONS });
  const startedAt = new Date(Date.now() - 60_000);
  const finished = await Attempt.create({
    studentId: student._id,
    quizId: quiz._id,
    attemptNumber: 1,
    status: 'submitted',
    startedAt,
    expiresAt: new Date(startedAt.getTime() + 600_000),
    submittedAt: new Date(),
    ...snapshotOf(quiz),
    result: {
      earnedPoints: 2.5,
      totalPoints: 8,
      percentage: 31.25,
      passed: false,
      correctCount: 1,
      answeredCount: 3,
      questionCount: 3,
    },
    gradedBy: admin._id,
  });
  // Stored as a decimal although it is a whole number: must come back as one.
  await Attempt.collection.updateOne(
    { _id: finished._id },
    { $set: { 'result.earnedPoints': new Double(2) } },
  );
  const running = await Attempt.create({
    studentId: other._id,
    quizId: quiz._id,
    attemptNumber: 1,
    startedAt,
    expiresAt: new Date(Date.now() + 600_000),
    ...snapshotOf(quiz, quiz.questions.slice(0, 2)),
    answers: [
      {
        questionId: quiz.questions[0]._id,
        selectedOptionId: 'b',
        clientSeq: Date.now(),
        savedAt: new Date(),
      },
    ],
  });
  await AttemptAllowance.create({ quizId: quiz._id, studentId: student._id, extraAttempts: 3 });
  await Notification.create({
    userId: student._id,
    type: 'lesson_published',
    targetId: lesson._id,
    title: lesson.title,
    notifiedAt: new Date(),
  });
  return { teacher, student, other, subject, group, lesson, quiz, finished, running };
}

/** Every record and index as stored, types included, to compare before and after. */
export async function dumpData({ omit = [] } = {}) {
  const dump = {};
  for (const { name, fullOnly } of BACKUP_COLLECTIONS) {
    if (fullOnly) continue;
    const collection = mongoose.connection.db.collection(name);
    const records = await collection.find({}, { promoteValues: false, sort: { _id: 1 } }).toArray();
    dump[name] = records
      .filter(({ _id }) => !omit.some((id) => id.equals(_id)))
      .map((record) => EJSON.stringify(record, { relaxed: false }));
    dump[`${name} indexes`] = (await collection.listIndexes().toArray())
      .map((index) => JSON.stringify(index))
      .sort();
  }
  return dump;
}

export async function temporaryCollections() {
  const found = await mongoose.connection.db.listCollections().toArray();
  return found.map(({ name }) => name).filter((name) => name.startsWith('__restore_'));
}

/** Change a backup line by line. `change` gets and returns the parsed lines. */
export function rewriteBackup(buffer, change) {
  const lines = gunzipSync(buffer).toString().trimEnd().split('\n').map(JSON.parse);
  return makeBackup(change(lines));
}

export const makeBackup = (lines) =>
  gzipSync(lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
