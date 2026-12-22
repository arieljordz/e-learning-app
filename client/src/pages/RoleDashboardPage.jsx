import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import Card from '../components/ui/Card.jsx';
import StudentOverview from '../features/attempts/StudentOverview.jsx';
import { selectCurrentUser } from '../features/auth/authSlice.js';
import SystemStatus from '../features/system/SystemStatus.jsx';
import { NAVIGATION } from '../layouts/navigation.js';
import { listUsers } from '../services/usersService.js';

const STAT_QUERIES = [
  { key: 'teachers', label: 'Teachers', params: { role: 'teacher' } },
  { key: 'students', label: 'Students', params: { role: 'student' } },
  { key: 'inactive', label: 'Inactive accounts', params: { isActive: 'false' } },
];

/** Admin overview: account counts from the users endpoint (limit=1 reads only totals). */
function AdminStats() {
  const [counts, setCounts] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all(
      STAT_QUERIES.map((stat) =>
        listUsers({ ...stat.params, limit: 1 }, { signal: controller.signal }).then((page) => [
          stat.key,
          page.pagination.total,
        ]),
      ),
    )
      .then((entries) => setCounts(Object.fromEntries(entries)))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  return (
    <section aria-labelledby="stats-heading">
      <h2 id="stats-heading" className="sr-only">
        Account statistics
      </h2>
      <ul className="grid gap-4 sm:grid-cols-3">
        {STAT_QUERIES.map((stat) => (
          <li key={stat.key}>
            <Card>
              <p className="text-sm text-ink-500">{stat.label}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-ink-900">
                {failed ? '-' : (counts?.[stat.key] ?? '…')}
              </p>
            </Card>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm">
        <Link to="/admin/users" className="font-medium text-brand-700 hover:underline">
          Manage users
        </Link>
      </p>
    </section>
  );
}

/** Role home page. Feature phases replace the "coming next" list with real content. */
export default function RoleDashboardPage({ role }) {
  const user = useSelector(selectCurrentUser);
  const { title, items } = NAVIGATION[role];
  const upcoming = items.filter((item) => !item.to);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">{title} dashboard</h1>
        {user && <p className="mt-1 text-sm text-ink-500">Welcome back, {user.firstName}.</p>}
      </div>

      {role === 'admin' && (
        <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
          <AdminStats />
          <SystemStatus />
        </div>
      )}

      {role === 'student' && <StudentOverview />}

      {upcoming.length > 0 && (
        <Card>
          <h2 className="font-semibold text-ink-900">Coming next</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink-700">
            {upcoming.map((item) => (
              <li key={item.label} className="flex justify-between gap-4">
                <span>{item.label}</span>
                <span className="text-ink-500">Phase {item.phase}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
