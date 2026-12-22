import { beforeEach, describe, expect, it } from 'vitest';
import { createTestUser, useTestDatabase } from '../../test/helpers.js';
import { Lesson } from '../lessons/lesson.model.js';
import { Quiz } from '../quizzes/quiz.model.js';
import { Subject } from '../subjects/subject.model.js';
import { multipleChoice, practiceQuiz, trueFalse } from './builders.js';
import { importContent, parseContent } from './contentImport.service.js';
import { renderReviewPage } from './reviewPage.js';

const makeContent = () => [
  {
    name: 'Science',
    description: 'About nature.',
    lessons: [
      {
        title: 'Cells',
        content: '<p onclick="x()">Small</p><script>alert(1)</script>',
        quizzes: [
          practiceQuiz('Cells quiz', [
            multipleChoice('Which part holds DNA?', 'Nucleus', ['Wall', 'Membrane'], 'It does.'),
            trueFalse('Plants have cells.', true, 'All living things do.'),
          ]),
        ],
      },
    ],
  },
];

const counts = () => Promise.all([Subject, Lesson, Quiz].map((model) => model.countDocuments()));

const actions = (report) => report.map(({ kind, action }) => `${kind}: ${action}`);

describe('content import', () => {
  useTestDatabase();

  let actor;
  beforeEach(async () => {
    const teacher = await createTestUser({ role: 'teacher' });
    actor = { id: teacher.id, role: 'teacher' };
  });

  it('adds sanitized drafts owned by the teacher', async () => {
    await importContent(makeContent(), { actor, apply: true });

    const lesson = await Lesson.findOne().lean();
    const quiz = await Quiz.findOne().lean();
    expect(lesson).toMatchObject({ content: '<p>Small</p>', status: 'draft', publishedAt: null });
    expect(String(lesson.teacherId)).toBe(actor.id);
    expect(quiz).toMatchObject({ status: 'draft', maxAttempts: 3, durationSeconds: 900 });
    expect(String(quiz.lessonId)).toBe(String(lesson._id));
    const [choice, statement] = quiz.questions;
    expect(choice.options.find(({ id }) => id === choice.correctOptionId).text).toBe('Nucleus');
    expect(statement.options.map(({ text }) => text)).toEqual(['True', 'False']);
  });

  it('writes nothing in a preview, even before the teacher exists', async () => {
    for (const owner of [actor, null]) {
      const report = await importContent(makeContent(), { actor: owner });
      expect(actions(report)).toEqual(['subject: create', 'lesson: create', 'quiz: create']);
    }
    expect(await counts()).toEqual([0, 0, 0]);
  });

  it('keeps existing items and their edits when run again', async () => {
    await importContent(makeContent(), { actor, apply: true });
    await Lesson.updateOne({}, { title: 'CELLS', content: '<p>Edited</p>', status: 'published' });

    const report = await importContent(makeContent(), { actor, apply: true });

    expect(actions(report)).toEqual(['subject: exists', 'lesson: exists', 'quiz: exists']);
    expect(await counts()).toEqual([1, 1, 1]);
    expect(await Lesson.findOne().lean()).toMatchObject({
      content: '<p>Edited</p>',
      status: 'published',
    });
  });

  it('finishes an interrupted import', async () => {
    await importContent(makeContent(), { actor, apply: true });
    await Quiz.deleteMany({});

    const report = await importContent(makeContent(), { actor, apply: true });

    expect(actions(report)).toEqual(['subject: exists', 'lesson: exists', 'quiz: create']);
    expect(await counts()).toEqual([1, 1, 1]);
  });

  it('adds nothing to an archived lesson or subject', async () => {
    await importContent(makeContent(), { actor, apply: true });
    await Lesson.updateOne({}, { status: 'archived' });
    const lessonReport = await importContent(makeContent(), { actor, apply: true });
    expect(actions(lessonReport)).toEqual(['subject: exists', 'lesson: skipped (archived)']);

    await Subject.updateOne({}, { isArchived: true });
    const subjectReport = await importContent(makeContent(), { actor, apply: true });
    expect(actions(subjectReport)).toEqual(['subject: skipped (archived)']);
    expect(await counts()).toEqual([1, 1, 1]);
  });

  it("leaves another teacher's lesson with the same title alone", async () => {
    const other = await createTestUser({ role: 'teacher' });
    const subject = await Subject.create({ name: 'science', createdBy: other._id });
    await Lesson.create({ title: 'Cells', subjectId: subject._id, teacherId: other._id });

    await importContent(makeContent(), { actor, apply: true });

    expect(await counts()).toEqual([1, 2, 1]);
    const quiz = await Quiz.findOne().lean();
    expect(String(quiz.teacherId)).toBe(actor.id);
  });

  it('rejects invalid content before writing any of it', async () => {
    const [valid] = makeContent();
    const [broken] = makeContent();
    broken.name = 'Mathematics';
    broken.lessons[0].quizzes[0].questions[0].correctOptionId = 'missing';

    await expect(importContent([valid, broken], { actor, apply: true })).rejects.toThrow(
      '1.lessons.0.quizzes.0.questions.0.correctOptionId: Choose the correct answer.',
    );
    expect(await counts()).toEqual([0, 0, 0]);
  });

  it('rejects empty lessons and repeated titles', () => {
    const [empty] = makeContent();
    empty.lessons[0].content = '<p> </p>';
    expect(() => parseContent([empty])).toThrow('Add some content.');

    const [repeated] = makeContent();
    repeated.lessons.push({ ...repeated.lessons[0], title: 'cells' });
    expect(() => parseContent([repeated])).toThrow('Lesson titles must be different');
  });

  it('renders a review page with answers marked and text escaped', () => {
    const content = makeContent();
    content[0].lessons[0].quizzes[0].questions[1].prompt = 'Is 1 < 2 & true?';
    const page = renderReviewPage(parseContent(content));
    expect(page).toContain('<strong>Nucleus</strong> (correct)');
    expect(page).toContain('Is 1 &lt; 2 &amp; true?');
    expect(page).not.toContain('<script>');
  });
});
