import { Lock, Medal } from 'lucide-react';
import { Link } from 'react-router';
import LoadError from '../../components/LoadError.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import Card from '../../components/ui/Card.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { getAchievements } from '../../services/achievementsService.js';
import { formatLongDate } from '../../utils/forms.js';
import { classTitle } from '../classes/format.js';
import LeaderboardChoice from './LeaderboardChoice.jsx';

function Badge({ badge }) {
  const { name, description, progress, target, earnedAt } = badge;
  const Icon = earnedAt ? Medal : Lock;
  return (
    <li className="flex gap-3 rounded-xl bg-surface p-4 ring-1 ring-ink-200">
      <Icon
        aria-hidden="true"
        className={`mt-0.5 size-7 shrink-0 ${earnedAt ? 'text-brand-600' : 'text-ink-400'}`}
      />
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold text-ink-900">{name}</h3>
        <p className="text-ink-700">{description}</p>
        {earnedAt ? (
          <p className="mt-1 text-sm text-ink-500">Earned {formatLongDate(earnedAt)}</p>
        ) : (
          <div className="mt-2 space-y-1">
            <ProgressBar percent={(progress / target) * 100} />
            <p className="text-sm text-ink-500">
              {progress} of {target}
            </p>
          </div>
        )}
      </div>
    </li>
  );
}

function Achievements({ data }) {
  const { points, quizCount, badges, leaderboards } = data;
  const earnedCount = badges.filter(({ earnedAt }) => earnedAt).length;
  // Earned ones first; the API's order otherwise.
  const ordered = [
    ...badges.filter(({ earnedAt }) => earnedAt),
    ...badges.filter(({ earnedAt }) => !earnedAt),
  ];

  return (
    <>
      <Card>
        <p className="text-ink-500">Your points</p>
        <p className="text-5xl font-extrabold tabular-nums text-brand-700">{points}</p>
        <p className="mt-1 text-ink-700">
          From {quizCount} {quizCount === 1 ? 'quiz' : 'quizzes'}. Each quiz gives up to 100 points,
          for your best score.
        </p>
      </Card>

      <section aria-labelledby="badges-heading" className="space-y-3">
        <h2 id="badges-heading" className="text-xl font-bold text-ink-900">
          Badges{' '}
          <span className="font-normal text-ink-500">
            {earnedCount} of {badges.length}
          </span>
        </h2>
        <ul aria-labelledby="badges-heading" className="grid gap-3 sm:grid-cols-2">
          {ordered.map((badge) => (
            <Badge key={badge.id} badge={badge} />
          ))}
        </ul>
      </section>

      {leaderboards.length > 0 && (
        <Card as="section" aria-labelledby="leaderboards-heading">
          <h2 id="leaderboards-heading" className="text-xl font-bold text-ink-900">
            Class leaderboards
          </h2>
          <ul className="mb-3 mt-1">
            {leaderboards.map((item) => (
              <li key={item.id}>
                <Link
                  to={`/student/classes/${item.id}/leaderboard`}
                  className="inline-flex min-h-11 items-center font-semibold text-brand-700 [overflow-wrap:anywhere] hover:underline"
                >
                  {classTitle(item)}
                </Link>
              </li>
            ))}
          </ul>
          <LeaderboardChoice />
        </Card>
      )}
    </>
  );
}

/** A student's points and badges, visible only to them. */
export default function AchievementsPage() {
  const { status, data, error, reload } = useApiQuery(getAchievements, null);
  return (
    <div className="space-y-6">
      <div>
        <BackLink to="/student/results">My results</BackLink>
        <PageHeader title="My achievements" />
      </div>
      {status === 'loading' && <Skeleton label="Loading achievements" />}
      {status === 'error' && (
        <LoadError title="Couldn't load your achievements" error={error} onRetry={reload} />
      )}
      {data && <Achievements data={data} />}
    </div>
  );
}
