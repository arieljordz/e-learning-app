import { ChartColumn, Folder, Users } from 'lucide-react';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listUsers } from '../../services/usersService.js';
import RecentActivity from '../audit/RecentActivity.jsx';
import SystemStatus from '../system/SystemStatus.jsx';

/** One item is enough to read the total. */
const STATS = [
  { label: 'Teachers', query: { role: 'teacher', limit: 1 } },
  { label: 'Students', query: { role: 'student', limit: 1 } },
  { label: 'Inactive accounts', query: { isActive: 'false', limit: 1 } },
];

function Stat({ label, query }) {
  const { status, data } = useApiQuery(listUsers, query);
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-3xl font-extrabold tabular-nums text-ink-900">
        {data?.pagination.total ?? (status === 'error' ? '-' : '…')}
      </dd>
    </div>
  );
}

/** Admin home: accounts, shortcuts, recent activity, and system status. */
export default function AdminOverview() {
  return (
    <>
      <div className="flex flex-wrap gap-3 max-sm:*:flex-1">
        <ButtonLink icon={Users} to="/admin/users">
          Manage users
        </ButtonLink>
        <ButtonLink icon={Folder} variant="secondary" to="/admin/subjects">
          Subjects
        </ButtonLink>
        <ButtonLink icon={ChartColumn} variant="secondary" to="/admin/results">
          Results
        </ButtonLink>
      </div>
      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Account statistics
        </h2>
        <Card>
          <dl className="grid grid-cols-3 gap-4">
            {STATS.map((stat) => (
              <Stat key={stat.label} {...stat} />
            ))}
          </dl>
        </Card>
      </section>
      <div className="grid gap-8 xl:grid-cols-[1fr_20rem] xl:items-start">
        <RecentActivity />
        <SystemStatus />
      </div>
    </>
  );
}
