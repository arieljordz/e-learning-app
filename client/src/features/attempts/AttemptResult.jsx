import Alert from '../../components/ui/Alert.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { formatDateTime } from '../../utils/forms.js';

/** Score of a finished attempt, as calculated by the server. */
export default function AttemptResult({ attempt }) {
  const { result } = attempt;
  // The page submits by itself at zero, which reaches the server just after the deadline.
  const ranOut =
    attempt.status === 'expired' ||
    Date.parse(attempt.submittedAt) >= Date.parse(attempt.expiresAt);
  const facts = [
    ['Points', `${result.earnedPoints} of ${result.totalPoints}`],
    ['Correct', `${result.correctCount} of ${result.questionCount}`],
    ['Answered', `${result.answeredCount} of ${result.questionCount}`],
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {ranOut && (
        <Alert tone="info" title="Time is up">
          The answers you had saved were graded.
        </Alert>
      )}
      <Card>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 [overflow-wrap:anywhere]">
          {attempt.quiz.title}
        </h1>
        <p className="mt-1 text-sm text-ink-500">
          Attempt {attempt.attemptNumber}
          {attempt.submittedAt && ` · Submitted ${formatDateTime(attempt.submittedAt)}`}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <p className="text-4xl font-bold tabular-nums text-ink-900">{result.percentage}%</p>
          <StatusBadge tone={result.passed ? 'success' : 'danger'}>
            {result.passed ? 'Passed' : 'Not passed'}
          </StatusBadge>
        </div>
        <dl className="mt-6 grid grid-cols-3 gap-4">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-ink-500">{label}</dt>
              <dd className="mt-1 font-semibold text-ink-900">{value}</dd>
            </div>
          ))}
        </dl>
        <ButtonLink variant="secondary" className="mt-6" to={`/student/quizzes/${attempt.quiz.id}`}>
          Back to quiz
        </ButtonLink>
      </Card>
    </div>
  );
}
