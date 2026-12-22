import { parseCsv, toCsv } from '../../utils/csv.js';
import { QUESTION_TYPE_LABELS } from './labels.js';
import { MAX_ACCEPTED_ANSWERS, MAX_OPTIONS, newQuestion, validateQuestion } from './quizForm.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, MAX_OPTIONS);
const COLUMNS = [
  'Type',
  'Question',
  'Points',
  'Answer',
  ...LETTERS.map((letter) => `Option ${letter}`),
  'Explanation',
];
const LIMITS = { prompt: 1000, option: 300, answer: 200, explanation: 1000 };

const TYPES = Object.fromEntries(
  Object.entries(QUESTION_TYPE_LABELS).flatMap(([type, label]) => [
    [type, type],
    [label.toLowerCase(), type],
  ]),
);

function answerCell({ type, options, correctOptionId, acceptedAnswers }) {
  if (type === 'fill_blank') return acceptedAnswers.join('\n');
  if (type === 'true_false') return correctOptionId === 'true' ? 'True' : 'False';
  if (type === 'essay') return '';
  return LETTERS[options.findIndex(({ id }) => id === correctOptionId)] ?? '';
}

/** Questions as a CSV file, with the correct answers. */
export const questionsToCsv = (questions) =>
  toCsv([
    COLUMNS,
    ...questions.map((question) => [
      QUESTION_TYPE_LABELS[question.type],
      question.prompt,
      question.points,
      answerCell(question),
      ...LETTERS.map((_, index) =>
        question.type === 'multiple_choice' ? (question.options[index]?.text ?? '') : '',
      ),
      question.explanation,
    ]),
  ]);

/** One question of each type, to show the format. */
export const TEMPLATE_CSV = questionsToCsv([
  {
    type: 'multiple_choice',
    prompt: 'Which planet is closest to the Sun?',
    points: 1,
    options: [
      { id: '1', text: 'Venus' },
      { id: '2', text: 'Mercury' },
      { id: '3', text: 'Mars' },
    ],
    correctOptionId: '2',
    explanation: 'Mercury is the first planet from the Sun.',
  },
  {
    type: 'true_false',
    prompt: 'The Moon makes its own light.',
    points: 1,
    correctOptionId: 'false',
    explanation: 'It reflects the light of the Sun.',
  },
  {
    type: 'fill_blank',
    prompt: 'Plants make food from ____.',
    points: 1,
    acceptedAnswers: ['sunlight', 'light'],
    explanation: '',
  },
  { type: 'essay', prompt: 'Why do we have seasons?', points: 5, explanation: '' },
]);

/** The letter of an option, or its exact text. */
function findCorrectOption(answer, options) {
  const wanted = answer.toLowerCase();
  const byLetter = options.find(({ letter }) => letter.toLowerCase() === wanted);
  return byLetter ?? options.find(({ text }) => text.toLowerCase() === wanted);
}

/** @returns {{ question: object, problems: string[] }} the question in the shape of the editor */
function toQuestion(cell) {
  const type = TYPES[cell('type').toLowerCase()];
  if (!type) {
    const names = Object.values(QUESTION_TYPE_LABELS).join(', ');
    return { question: null, problems: [`The type must be one of: ${names}.`] };
  }
  const question = {
    ...newQuestion(type),
    prompt: cell('question'),
    points: cell('points') || '1',
    explanation: cell('explanation'),
  };
  const answer = cell('answer');
  const problems = [];

  if (type === 'multiple_choice') {
    const options = LETTERS.map((letter) => ({ letter, text: cell(`option ${letter}`) }))
      .filter(({ text }) => text)
      .map((option) => ({ ...option, id: crypto.randomUUID() }));
    question.options = options.map(({ id, text }) => ({ id, text }));
    question.correctOptionId = findCorrectOption(answer, options)?.id ?? '';
    if (options.length < 2) problems.push('Add at least two options.');
    if (!question.correctOptionId) {
      problems.push('The answer must be the letter of an option, such as A.');
    }
  } else if (type === 'true_false') {
    question.correctOptionId = ['true', 'false'].find((id) => id === answer.toLowerCase()) ?? '';
    if (!question.correctOptionId) problems.push('The answer must be True or False.');
  } else if (type === 'fill_blank') {
    question.acceptedAnswers = answer
      .split(/\r?\n/)
      .map((text) => text.trim())
      .filter(Boolean);
    if (question.acceptedAnswers.length === 0) problems.push('Add an answer.');
    if (question.acceptedAnswers.length > MAX_ACCEPTED_ANSWERS) {
      problems.push(`Use at most ${MAX_ACCEPTED_ANSWERS} answers.`);
    }
  }

  const errors = {};
  validateQuestion(question, 'q', errors);
  // The rest is about answers, which are described above in the words of the file.
  if (errors['q.prompt']) problems.push('Write a question.');
  if (errors['q.points']) problems.push('Points must be a whole number from 1 to 100.');
  if (Object.values(errors).some((message) => message.includes('must be different'))) {
    problems.push('Options and answers must be different from each other.');
  }
  const tooLong = [
    ['question', [question.prompt], LIMITS.prompt],
    ['option', question.options.map(({ text }) => text), LIMITS.option],
    ['answer', question.acceptedAnswers ?? [], LIMITS.answer],
    ['explanation', [question.explanation], LIMITS.explanation],
  ];
  for (const [name, texts, limit] of tooLong) {
    if (texts.some((text) => text.length > limit)) {
      problems.push(`The ${name} can have at most ${limit} characters.`);
    }
  }
  return { question, problems };
}

/**
 * Read questions for the editor. Nothing is returned when any row has a problem,
 * so a file is never added in part without the teacher noticing.
 * @returns {{ questions: object[], problems: string[] }}
 */
export function questionsFromCsv(text, { max }) {
  const fail = (...problems) => ({ questions: [], problems });
  const rows = parseCsv(text);
  if (!rows) return fail('The file is damaged: a quoted text has no end.');
  const [header = [], ...body] = rows;
  const positions = new Map(header.map((name, index) => [name.trim().toLowerCase(), index]));
  const missing = ['Type', 'Question', 'Answer'].filter((n) => !positions.has(n.toLowerCase()));
  if (missing.length > 0) {
    return fail(`The first row must have these column names. Missing: ${missing.join(', ')}.`);
  }

  const questions = [];
  const problems = [];
  body.forEach((row, index) => {
    if (row.every((cell) => cell.trim() === '')) return;
    const cell = (name) => (row[positions.get(name.toLowerCase())] ?? '').trim();
    const result = toQuestion(cell);
    questions.push(result.question);
    // Row 1 is the header.
    if (result.problems.length > 0) problems.push(`Row ${index + 2}: ${result.problems.join(' ')}`);
  });
  if (questions.length === 0) return fail('The file has no questions.');
  if (questions.length > max) {
    return fail(`The file has ${questions.length} questions, but there is room for only ${max}.`);
  }
  return problems.length > 0 ? fail(...problems) : { questions, problems };
}
