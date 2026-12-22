import Card from '../../components/ui/Card.jsx';
import { isAnswered } from '../attempts/answers.js';

const STYLES = {
  right: 'bg-success-50 text-success-700 ring-success-600/30',
  wrong: 'bg-danger-50 text-danger-700 ring-danger-600/30',
  plain: 'text-ink-900 ring-ink-200',
};

/** What was chosen or typed and what is right. The notes say it in words, not only in color. */
function answerRows(question, whose) {
  const given = (isCorrect) => ({
    note: `${whose}, ${isCorrect ? 'Correct' : 'Incorrect'}`,
    style: isCorrect ? STYLES.right : STYLES.wrong,
  });

  if (question.type === 'fill_blank') {
    const { text, isCorrect, acceptedAnswers } = question;
    return [
      ...(isAnswered(question) ? [{ key: 'given', text, ...given(isCorrect) }] : []),
      ...(isCorrect ? [] : acceptedAnswers).map((accepted) => ({
        key: `accepted-${accepted}`,
        text: accepted,
        note: 'Accepted answer',
        style: STYLES.right,
      })),
    ];
  }

  return question.options.map(({ id, text }) => {
    const correct = id === question.correctOptionId;
    if (id === question.selectedOptionId) return { key: id, text, ...given(correct) };
    return {
      key: id,
      text,
      note: correct ? 'Correct answer' : null,
      style: correct ? STYLES.right : STYLES.plain,
    };
  });
}

/**
 * Every question with the given and the correct answer.
 * @param {{ review: object[], whose: string }} props `whose` labels the given answer
 */
export default function AnswerReview({ review, whose }) {
  return (
    <section aria-labelledby="review-heading" className="space-y-4">
      <h2 id="review-heading" className="text-xl font-bold text-ink-900">
        Answers
      </h2>
      <ol className="space-y-4">
        {review.map((question, index) => (
          <li key={question.id}>
            <Card>
              <p className="text-sm text-ink-500">
                Question {index + 1}, {question.earnedPoints} of {question.points}{' '}
                {question.points === 1 ? 'point' : 'points'}
                {!isAnswered(question) && ', Not answered'}
              </p>
              <p className="mt-1 whitespace-pre-line text-lg font-semibold text-ink-900 [overflow-wrap:anywhere]">
                {question.prompt}
              </p>
              <ul className="mt-3 space-y-2">
                {answerRows(question, whose).map(({ key, text, note, style }) => (
                  <li
                    key={key}
                    className={`flex flex-wrap justify-between gap-x-3 rounded-lg px-4 py-3 ring-1 ring-inset ${style}`}
                  >
                    <span className="[overflow-wrap:anywhere]">{text}</span>
                    {note && <span className="font-semibold">{note}</span>}
                  </li>
                ))}
              </ul>
              {question.explanation && (
                <p className="mt-3 whitespace-pre-line text-ink-700">{question.explanation}</p>
              )}
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}
