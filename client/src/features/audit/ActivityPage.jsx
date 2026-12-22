import { useState } from 'react';
import LoadError from '../../components/LoadError.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listAuditLogs } from '../../services/usersService.js';
import { toOptions } from '../../utils/contentLabels.js';
import { ACTION_LABELS } from './actionLabels.js';
import ActivityList from './ActivityList.jsx';

const ACTION_OPTIONS = toOptions(ACTION_LABELS, 'All actions');

/** Admin view of security-relevant platform activity (newest first). */
export default function ActivityPage() {
  const [filters, setFilters] = useState({ action: '', page: 1 });
  const { status, data, error, reload } = useApiQuery(listAuditLogs, { ...filters, limit: 25 });
  const entries = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity"
        description="Sign-ins and account changes across the platform."
      />
      <SelectField
        label="Action"
        className="sm:max-w-xs"
        options={ACTION_OPTIONS}
        value={filters.action}
        onChange={(event) => setFilters({ action: event.target.value, page: 1 })}
      />

      {status === 'loading' && <Skeleton label="Loading activity" />}
      {status === 'error' && (
        <LoadError title="Couldn't load activity" error={error} onRetry={reload} />
      )}
      {data && entries.length === 0 && <EmptyState title="No activity yet" />}
      {entries.length > 0 && (
        <div>
          <ActivityList entries={entries} />
          <Pagination
            label="Activity pagination"
            pagination={data.pagination}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </div>
      )}
    </div>
  );
}
