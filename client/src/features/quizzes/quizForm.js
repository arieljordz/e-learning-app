/**
 * Form state for the quiz editor. Number inputs hold strings while typing;
 * toQuizPayload() converts them, and validateQuiz() reports problems under the
 * same field paths as the API ("questions.0.options.1.text").
 */

export const MAX_OPTIONS = 6;
export const MAX_QUESTIONS = 100;
export const MAX_ACCEPTED_ANSWERS = 10;
export const MAX_ANSWER_LENGTH = 200;
export const MAX_ESSAY_LENGTH = 5000;

const newId = () => crypto.randomUUID();
const newOption = () => ({ id: newId(), text: '' });

export function newQuestion(type) {
  return {
    key: newId(),
    type,
    prompt: '',
    options: type === 'multiple_choice' ? [newOption(), newOption()] : [],
    correctOptionId: '',
    ...(type === 'fill_blank' && { acceptedAnswers: [''] }),
    points: '1',
    explanation: '',
  };
}

export const addOption = (question) => ({
  ...question,
  options: [...question.options, newOption()],
});

export const removeOption = (question, id) => ({
  ...question,
  options: question.options.filter((option) => option.id !== id),
  correctOptionId: question.correctOptionId === id ? '' : question.correctOptionId,
});

/** Swap the item at `index` with its neighbour (`offset` of -1 or 1). */
export function moveItem(items, index, offset) {
  const next = [...items];
  [next[index], next[index + offset]] = [next[index + offset], next[index]];
  return next;
}

export const toQuizForm = (quiz) => ({
  title: quiz?.title ?? '',
  instructions: quiz?.instructions ?? '',
  durationMinutes: String((quiz?.durationSeconds ?? 600) / 60),
  passingScorePercent: String(quiz?.passingScorePercent ?? 60),
  maxAttempts: String(quiz?.maxAttempts ?? 1),
  showAnswersAfterSubmit: quiz?.showAnswersAfterSubmit ?? false,
  shuffleQuestions: quiz?.shuffleQuestions ?? false,
  shuffleOptions: quiz?.shuffleOptions ?? false,
  awardsCertificate: quiz?.awardsCertificate ?? false,
  questions: (quiz?.questions ?? []).map((question) => ({
    ...question,
    key: question.id,
    points: String(question.points),
  })),
});

const toNumber = (text) => (text.trim() === '' ? NaN : Number(text));

/** The answer key in the field that fits the type. Essays have none. */
function answerKey({ type, acceptedAnswers, correctOptionId }) {
  if (type === 'essay') return {};
  return type === 'fill_blank' ? { acceptedAnswers } : { correctOptionId };
}

export const toQuizPayload = (values) => ({
  title: values.title,
  instructions: values.instructions,
  durationSeconds: Math.round(toNumber(values.durationMinutes) * 60),
  passingScorePercent: toNumber(values.passingScorePercent),
  maxAttempts: toNumber(values.maxAttempts),
  showAnswersAfterSubmit: values.showAnswersAfterSubmit,
  shuffleQuestions: values.shuffleQuestions,
  shuffleOptions: values.shuffleOptions,
  awardsCertificate: values.awardsCertificate,
  questions: values.questions.map((question) => ({
    ...(question.id && { id: question.id }),
    type: question.type,
    prompt: question.prompt,
    // True/false options are fixed by the server.
    ...(question.type === 'multiple_choice' && { options: question.options }),
    ...answerKey(question),
    points: toNumber(question.points),
    explanation: question.explanation,
  })),
});

function validateQuestion(question, path, errors) {
  if (!question.prompt.trim()) errors[`${path}.prompt`] = 'Required.';
  if (!isWholeBetween(question.points, 1, 100)) {
    errors[`${path}.points`] = 'Use a whole number from 1 to 100.';
  }

  if (question.type === 'essay') return;
  if (question.type === 'fill_blank') {
    checkTexts(
      question.acceptedAnswers,
      (index) => `${path}.acceptedAnswers.${index}`,
      'Each accepted answer must be different.',
      errors,
    );
    return;
  }
  if (!question.correctOptionId) errors[`${path}.correctOptionId`] = 'Choose the correct answer.';
  if (question.type === 'multiple_choice') {
    checkTexts(
      question.options.map(({ text }) => text),
      (index) => `${path}.options.${index}.text`,
      'Each option must be different.',
      errors,
    );
  }
}

/** Every text must be filled in and different. The server compares more strictly. */
function checkTexts(texts, pathOf, duplicateMessage, errors) {
  const seen = new Set();
  texts.forEach((text, index) => {
    const normalized = text.trim().toLowerCase();
    if (!normalized) errors[pathOf(index)] = 'Required.';
    else if (seen.has(normalized)) errors[pathOf(index)] = duplicateMessage;
    seen.add(normalized);
  });
}

function isWholeBetween(text, min, max) {
  const value = toNumber(text);
  return Number.isInteger(value) && value >= min && value <= max;
}

export function validateQuiz(values) {
  const errors = {};
  if (!values.title.trim()) errors.title = 'Required.';
  const minutes = toNumber(values.durationMinutes);
  if (!(minutes >= 0.5 && minutes <= 240)) {
    errors.durationSeconds = 'Use 0.5 to 240 minutes.';
  }
  if (!isWholeBetween(values.passingScorePercent, 0, 100)) {
    errors.passingScorePercent = 'Use a whole number from 0 to 100.';
  }
  if (!isWholeBetween(values.maxAttempts, 1, 20)) {
    errors.maxAttempts = 'Use a whole number from 1 to 20.';
  }
  values.questions.forEach((question, index) =>
    validateQuestion(question, `questions.${index}`, errors),
  );
  return errors;
}

/** The top-level payload fields that differ, so an update sends only those. */
export const changedFields = (before, after) =>
  Object.fromEntries(
    Object.entries(after).filter(
      ([name, value]) => JSON.stringify(value) !== JSON.stringify(before[name]),
    ),
  );
