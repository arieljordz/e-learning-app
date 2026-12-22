import { Link } from 'react-router';
import { describeEnd, formatScore } from './format.js';
import { OutcomeBadge } from './ScoreCard.jsx';

/**
 * Finished attempts with their scores. Rows are titled by student for staff
 * (whose results include `student`) and by quiz for students.
 * @param {{ items: object[], label: string, basePath: string }} props
 */
export default function ResultList({ items, label, basePath }) {
  return (
    <ul aria-label={label} className="divide-y divide-ink-200">
      {items.map((attempt) => {
        const { student, quiz, result } = attempt;
        return (
          <li key={attempt.id} className="group relative flex items-center gap-4 py-3">
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <Link
                to={`${basePath}/${attempt.id}`}
                className="font-semibold text-ink-900 underline-offset-2 after:absolute after:inset-0 group-hover:underline"
              >
                {student ? student.name : quiz.title}
              </Link>
              {student && <p className="text-ink-700">{quiz.title}</p>}
              <p className="text-sm text-ink-500">
                Attempt {attempt.attemptNumber}. {describeEnd(attempt)}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row-reverse sm:items-center sm:gap-3">
              <p className="text-lg font-bold tabular-nums text-ink-900 sm:w-20 sm:text-right">
                {formatScore(result)}
              </p>
              <OutcomeBadge result={result} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
