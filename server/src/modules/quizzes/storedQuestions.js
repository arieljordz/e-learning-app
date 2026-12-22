/**
 * Map validated input to stored questions. Ids are kept only for questions
 * already in this quiz or bank; anything else gets a new server-generated id.
 */
export function toStoredQuestions(questions, existing = []) {
  const known = new Set(existing.map((question) => String(question._id)));
  return questions.map(({ id, ...question }) =>
    id && known.has(id.toLowerCase()) ? { _id: id, ...question } : question,
  );
}
