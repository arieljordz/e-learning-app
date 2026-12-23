import { useState } from 'react';
import { Award, Trophy } from 'lucide-react';
import LoadError from '../../components/LoadError.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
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
      <PageHeader title="My results" description="Every quiz you have finished.">
        <div className="flex flex-wrap gap-2">
          <ButtonLink icon={Trophy} variant="secondary" to="/student/achievements">
            My achievements
          </ButtonLink>
          <ButtonLink icon={Award} variant="secondary" to="/student/certificates">
            My certificates
          </ButtonLink>
        </div>
      </PageHeader>
      {status === 'loading' && <Skeleton label="Loading results" />}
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
