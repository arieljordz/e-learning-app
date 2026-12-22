export const MAX_ANSWER_LENGTH = 200;
export const MAX_ESSAY_LENGTH = 5000;

/**
 * The form in which typed answers are compared (P-32). Capital letters, extra
 * spaces, and the quote style phones insert don't matter. Spelling, accents, and
 * other punctuation do.
 */
export const normalizeTextAnswer = (text) =>
  text
    .normalize('NFKC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
