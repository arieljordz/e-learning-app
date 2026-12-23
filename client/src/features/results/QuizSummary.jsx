import { ChartLine } from 'lucide-react';
import { useSelector } from 'react-redux';
import LoadError from '../../components/LoadError.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { getQuizSummary } from '../../services/reportsService.js';
import { selectCurrentUser } from '../auth/authSlice.js';

const percent = (value) => (value === null ? '-' : `${value}%`);

/** Participation and scores of one quiz, not affected by the other filters. */
export default function QuizSummary({ quizId }) {
  const { role } = useSelector(selectCurrentUser);
  const { status, data: summary, error, reload } = useApiQuery(getQuizSummary, quizId);

  if (status === 'error') {
    return <LoadError title="Couldn't load the summary" error={error} onRetry={reload} />;
  }
  if (!summary) return <Spinner label="Loading summary" />;

  const unfinished = [
    summary.needsGradingCount > 0 && `${summary.needsGradingCount} waiting for a grade`,
    summary.inProgressCount > 0 && `${summary.inProgressCount} in progress`,
  ].filter(Boolean);
  const stats = [
    {
      label: 'Average score',
      value: percent(summary.averagePercentage),
      note:
        summary.averagePercentage !== null &&
        `Lowest ${percent(summary.lowestPercentage)}, highest ${percent(summary.highestPercentage)}`,
    },
    {
      label: 'Students who passed',
      value: `${summary.passedStudentCount} of ${summary.studentCount}`,
      note: 'In at least one attempt',
    },
    {
      label: 'Finished attempts',
      value: summary.finishedCount,
      note: unfinished.join(', '),
    },
  ];

  return (
    <section aria-labelledby="summary-heading">
      <h2 id="summary-heading" className="text-xl font-bold text-ink-900 [overflow-wrap:anywhere]">
        {summary.quiz.title}
      </h2>
      <Card className="mt-3">
        <dl className="grid gap-5 sm:grid-cols-3">
          {stats.map(({ label, value, note }) => (
            <div key={label}>
              <dt className="text-ink-500">{label}</dt>
              <dd className="text-3xl font-extrabold tabular-nums text-ink-900">{value}</dd>
              {note && <dd className="text-sm text-ink-500">{note}</dd>}
            </div>
          ))}
        </dl>
        {summary.finishedCount > 0 && (
          <ButtonLink
            icon={ChartLine}
            variant="secondary"
            size="sm"
            className="mt-5"
            to={`/${role}/quizzes/${quizId}/analytics`}
          >
            Question analysis
          </ButtonLink>
        )}
      </Card>
    </section>
  );
}
