import LoadError from '../../components/LoadError.jsx';
import SectionHeader from '../../components/SectionHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listAuditLogs } from '../../services/usersService.js';
import ActivityList from './ActivityList.jsx';

const LATEST_QUERY = { limit: 5 };

/** The latest activity, for the admin home page. */
export default function RecentActivity() {
  const { status, data, error, reload } = useApiQuery(listAuditLogs, LATEST_QUERY);

  return (
    <section aria-labelledby="activity-heading">
      <SectionHeader id="activity-heading" title="Recent activity" to="/admin/activity">
        All activity
      </SectionHeader>
      {status === 'loading' && <Skeleton label="Loading activity" />}
      {status === 'error' && (
        <LoadError title="Couldn't load activity" error={error} onRetry={reload} />
      )}
      {data?.items.length === 0 && <p className="text-ink-500">No activity yet.</p>}
      {data && <ActivityList entries={data.items} />}
    </section>
  );
}
