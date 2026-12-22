import { useState } from 'react';
import { Award } from 'lucide-react';
import { Link } from 'react-router';
import LoadError from '../../components/LoadError.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listCertificates } from '../../services/certificatesService.js';
import { formatLongDate } from '../../utils/forms.js';

/** The certificates a student has earned, newest first. */
export default function MyCertificatesPage() {
  const [page, setPage] = useState(1);
  const { status, data, error, reload } = useApiQuery(listCertificates, { page, limit: 20 });

  return (
    <div className="space-y-6">
      <div>
        <BackLink to="/student/results">My results</BackLink>
        <PageHeader title="My certificates" description="Open one to print it or save it." />
      </div>
      {status === 'loading' && <Skeleton label="Loading certificates" />}
      {status === 'error' && (
        <LoadError title="Couldn't load your certificates" error={error} onRetry={reload} />
      )}
      {data?.items.length === 0 && (
        <EmptyState title="No certificates yet">
          Some quizzes give a certificate when you pass. Their page says so.
        </EmptyState>
      )}
      {data?.items.length > 0 && (
        <Card>
          <ul aria-label="My certificates" className="divide-y divide-ink-200">
            {data.items.map((item) => (
              <li key={item.id} className="group relative flex items-start gap-3 py-3">
                <Award aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-brand-600" />
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <Link
                    to={`/student/certificates/${item.id}`}
                    className="font-semibold text-ink-900 underline-offset-2 after:absolute after:inset-0 group-hover:underline"
                  >
                    {item.quizTitle}
                  </Link>
                  <p className="text-sm text-ink-500">
                    {formatLongDate(item.earnedAt)}, {item.percentage}%
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            label="Certificates pagination"
            pagination={data.pagination}
            onPageChange={setPage}
          />
        </Card>
      )}
    </div>
  );
}
