import Card from '../../components/ui/Card.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { describeEnd } from './format.js';

export function PassBadge({ passed }) {
  return (
    <StatusBadge tone={passed ? 'success' : 'danger'}>
      {passed ? 'Passed' : 'Not passed'}
    </StatusBadge>
  );
}

/** Totals of a finished attempt, as calculated by the server. */
export default function ScoreCard({ attempt, heading, details, children }) {
  const { result } = attempt;
  const facts = [
    ['Points', `${result.earnedPoints} of ${result.totalPoints}`],
    ['Correct', `${result.correctCount} of ${result.questionCount}`],
    ['Answered', `${result.answeredCount} of ${result.questionCount}`],
  ];

  return (
    <Card>
      <h1 className="text-2xl font-bold tracking-tight text-ink-900 [overflow-wrap:anywhere]">
        {heading}
      </h1>
      {details && <p className="mt-1 text-ink-700 [overflow-wrap:anywhere]">{details}</p>}
      <p className="mt-1 text-sm text-ink-500">
        Attempt {attempt.attemptNumber} · {describeEnd(attempt)}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <p className="text-4xl font-bold tabular-nums text-ink-900">{result.percentage}%</p>
        <PassBadge passed={result.passed} />
      </div>
      <dl className="mt-6 grid grid-cols-3 gap-4">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-ink-500">{label}</dt>
            <dd className="mt-1 font-semibold text-ink-900">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex flex-wrap gap-3">{children}</div>
    </Card>
  );
}
