import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { describeEnd } from './format.js';

export function PassBadge({ passed }) {
  return (
    <StatusBadge tone={passed ? 'success' : 'danger'}>
      {passed ? 'Passed' : 'Not passed'}
    </StatusBadge>
  );
}

/**
 * Totals of a finished attempt, as calculated by the server.
 * @param {{ attempt: object, heading: string, details?: string, message?: string, children: import('react').ReactNode }} props
 */
export default function ScoreCard({ attempt, heading, details, message, children }) {
  const { result } = attempt;
  const facts = [
    ['Points', `${result.earnedPoints} of ${result.totalPoints}`],
    ['Correct', `${result.correctCount} of ${result.questionCount}`],
    ['Answered', `${result.answeredCount} of ${result.questionCount}`],
  ];

  return (
    <div className="[overflow-wrap:anywhere]">
      <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-ink-900 lg:text-4xl">
        {heading}
      </h1>
      {details && <p className="mt-1 text-lg text-ink-700">{details}</p>}
      <p className="mt-1 text-ink-500">
        Attempt {attempt.attemptNumber}. {describeEnd(attempt)}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <p className="text-6xl font-extrabold tabular-nums tracking-tighter text-brand-700 sm:text-7xl">
          {result.percentage}%
        </p>
        <PassBadge passed={result.passed} />
      </div>
      {message && <p className="mt-4 text-lg text-ink-900">{message}</p>}
      <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4 border-t border-ink-200 pt-5">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-ink-500">{label}</dt>
            <dd className="text-lg font-bold text-ink-900">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex flex-wrap gap-3 max-sm:*:w-full">{children}</div>
    </div>
  );
}
