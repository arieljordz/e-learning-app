import { useState } from 'react';
import LoadError from '../../components/LoadError.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listAttempts } from '../../services/attemptsService.js';
import ResultList from './ResultList.jsx';

/** A student's finished attempts, newest first. */
export default function MyResultsPage() {
  const [page, setPage] = useState(1);
  const { status, data, error, reload } = useApiQuery(listAttempts, {
    status: 'finished',
    page,
    limit: 20,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">My results</h1>
        <p className="mt-1 text-sm text-ink-500">Every quiz you have finished.</p>
      </div>
      {status === 'loading' && <Spinner label="Loading results" />}
      {status === 'error' && (
        <LoadError title="Couldn't load your results" error={error} onRetry={reload} />
      )}
      {data?.items.length === 0 && (
        <EmptyState title="No results yet">Your scores appear here after a quiz.</EmptyState>
      )}
      {data?.items.length > 0 && (
        <Card>
          <ResultList items={data.items} label="My results" basePath="/student/attempts" />
          <Pagination
            label="Results pagination"
            pagination={data.pagination}
            onPageChange={setPage}
          />
        </Card>
      )}
    </div>
  );
}
