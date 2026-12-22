import { Link } from 'react-router';
import { describeEnd } from './format.js';
import { PassBadge } from './ScoreCard.jsx';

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
          <li
            key={attempt.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
          >
            <div className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">
              <Link
                to={`${basePath}/${attempt.id}`}
                className="font-medium text-ink-900 hover:text-brand-700 hover:underline"
              >
                {student ? student.name : quiz.title}
              </Link>
              {student && <p className="text-sm text-ink-700">{quiz.title}</p>}
              <p className="text-sm text-ink-500">
                Attempt {attempt.attemptNumber} · {describeEnd(attempt)}
              </p>
            </div>
            <p className="font-semibold tabular-nums text-ink-900">{result.percentage}%</p>
            <PassBadge passed={result.passed} />
          </li>
        );
      })}
    </ul>
  );
}
