import Card from '../../components/ui/Card.jsx';

/** Text, not only color, tells which option was chosen and which is right. */
function optionNote(option, question, whose) {
  const chosen = option.id === question.selectedOptionId;
  const correct = option.id === question.correctOptionId;
  if (chosen) return `${whose} · ${correct ? 'Correct' : 'Incorrect'}`;
  return correct ? 'Correct answer' : null;
}

function optionStyle(option, question) {
  if (option.id === question.correctOptionId) {
    return 'bg-success-50 text-success-700 ring-success-600/30';
  }
  if (option.id === question.selectedOptionId)
    return 'bg-danger-50 text-danger-700 ring-danger-600/30';
  return 'text-ink-900 ring-ink-200';
}

/**
 * Every question with the chosen and the correct option.
 * @param {{ review: object[], whose: string }} props `whose` labels the chosen option
 */
export default function AnswerReview({ review, whose }) {
  return (
    <section aria-labelledby="review-heading" className="space-y-4">
      <h2 id="review-heading" className="text-lg font-semibold text-ink-900">
        Answers
      </h2>
      <ol className="space-y-4">
        {review.map((question, index) => (
          <li key={question.id}>
            <Card>
              <p className="text-sm text-ink-500">
                Question {index + 1} · {question.earnedPoints} of {question.points}{' '}
                {question.points === 1 ? 'point' : 'points'}
                {!question.selectedOptionId && ' · Not answered'}
              </p>
              <p className="mt-1 whitespace-pre-line font-medium text-ink-900 [overflow-wrap:anywhere]">
                {question.prompt}
              </p>
              <ul className="mt-3 space-y-2">
                {question.options.map((option) => {
                  const note = optionNote(option, question, whose);
                  return (
                    <li
                      key={option.id}
                      className={`flex flex-wrap justify-between gap-x-3 rounded-lg px-3 py-2 text-sm ring-1 ring-inset ${optionStyle(option, question)}`}
                    >
                      <span className="[overflow-wrap:anywhere]">{option.text}</span>
                      {note && <span className="font-medium">{note}</span>}
                    </li>
                  );
                })}
              </ul>
              {question.explanation && (
                <p className="mt-3 whitespace-pre-line text-sm text-ink-700">
                  {question.explanation}
                </p>
              )}
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}
