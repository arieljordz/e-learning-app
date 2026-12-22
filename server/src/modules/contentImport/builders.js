/** Helpers for writing content files (see README.md, "Import content"). */

/** Same prompt, same place: the correct option isn't always first, and reruns agree. */
function placeFor(prompt, count) {
  let hash = 0;
  for (const char of prompt) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return (hash >>> 8) % count;
}

export function multipleChoice(prompt, correct, wrong, explanation) {
  const texts = [...wrong];
  const place = placeFor(prompt, texts.length + 1);
  texts.splice(place, 0, correct);
  const options = texts.map((text, index) => ({ id: `option-${index + 1}`, text }));
  return {
    type: 'multiple_choice',
    prompt,
    options,
    correctOptionId: options[place].id,
    points: 1,
    explanation,
  };
}

export function trueFalse(prompt, isTrue, explanation) {
  return { type: 'true_false', prompt, correctOptionId: String(isTrue), points: 1, explanation };
}

/** Practice settings: 15 minutes, 60% to pass, 3 attempts, answers shown afterwards. */
export function practiceQuiz(title, questions) {
  return {
    title,
    instructions:
      'Choose the best answer for each question. You have 15 minutes and up to 3 attempts.',
    durationSeconds: 15 * 60,
    passingScorePercent: 60,
    maxAttempts: 3,
    showAnswersAfterSubmit: true,
    questions,
  };
}
