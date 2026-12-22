import { Link } from 'react-router';
import LoadError from '../../components/LoadError.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listResults } from '../../services/reportsService.js';
import ResultList from './ResultList.jsx';

const LATEST_QUERY = { limit: 5 };

/** Teacher dashboard content: the latest results on their quizzes. */
export default function TeacherOverview() {
  const { status, data, error, reload } = useApiQuery(listResults, LATEST_QUERY);

  return (
    <section aria-labelledby="latest-heading" className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="latest-heading" className="text-lg font-semibold text-ink-900">
          Latest results
        </h2>
        <Link to="/teacher/results" className="text-sm font-medium text-brand-700 hover:underline">
          All results
        </Link>
      </div>
      {status === 'loading' && <Spinner label="Loading results" />}
      {status === 'error' && (
        <LoadError title="Couldn't load results" error={error} onRetry={reload} />
      )}
      {data?.items.length === 0 && (
        <EmptyState title="No results yet">
          Results appear here when students finish a quiz.
        </EmptyState>
      )}
      {data?.items.length > 0 && (
        <Card>
          <ResultList items={data.items} label="Latest results" basePath="/teacher/results" />
        </Card>
      )}
    </section>
  );
}
