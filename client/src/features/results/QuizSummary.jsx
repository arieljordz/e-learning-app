import LoadError from '../../components/LoadError.jsx';
import Card from '../../components/ui/Card.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { getQuizSummary } from '../../services/reportsService.js';

const percent = (value) => (value === null ? '-' : `${value}%`);

/** Participation and scores of one quiz, not affected by the other filters. */
export default function QuizSummary({ quizId }) {
  const { status, data: summary, error, reload } = useApiQuery(getQuizSummary, quizId);

  if (status === 'error') {
    return <LoadError title="Couldn't load the summary" error={error} onRetry={reload} />;
  }
  if (!summary) return <Spinner label="Loading summary" />;

  const stats = [
    {
      label: 'Average score',
      value: percent(summary.averagePercentage),
      note:
        summary.finishedCount > 0 &&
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
      note: summary.inProgressCount > 0 && `${summary.inProgressCount} in progress`,
    },
  ];

  return (
    <section aria-labelledby="summary-heading">
      <h2
        id="summary-heading"
        className="text-lg font-semibold text-ink-900 [overflow-wrap:anywhere]"
      >
        {summary.quiz.title}
      </h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-3">
        {stats.map(({ label, value, note }) => (
          <li key={label}>
            <Card>
              <p className="text-sm text-ink-500">{label}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-ink-900">{value}</p>
              {note && <p className="mt-1 text-sm text-ink-500">{note}</p>}
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
