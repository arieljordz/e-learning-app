import { Link } from 'react-router';
import LoadError from '../../components/LoadError.jsx';
import SectionHeader from '../../components/SectionHeader.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listClasses } from '../../services/classesService.js';
import { classTitle } from './format.js';

const QUERY = { limit: 100 };

/** The classes a student is in. Hidden when there are none. */
export default function MyClasses() {
  const { status, data, error, reload } = useApiQuery(listClasses, QUERY);

  if (status === 'error') {
    return <LoadError title="Couldn't load your classes" error={error} onRetry={reload} />;
  }
  if (!data?.items.length) return null;
  return (
    <section aria-labelledby="classes-heading" className="space-y-3">
      <SectionHeader id="classes-heading" title="My classes" />
      <ul aria-labelledby="classes-heading" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.items.map((item) => (
          <li
            key={item.id}
            className="rounded-xl bg-surface p-4 ring-1 ring-ink-200 [overflow-wrap:anywhere]"
          >
            <p className="font-semibold text-ink-900">{classTitle(item)}</p>
            {item.teacher && <p className="text-ink-700">{item.teacher.name}</p>}
            {item.hasLeaderboard && (
              <Link
                to={`/student/classes/${item.id}/leaderboard`}
                aria-label={`Leaderboard of ${classTitle(item)}`}
                className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
              >
                Leaderboard
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
