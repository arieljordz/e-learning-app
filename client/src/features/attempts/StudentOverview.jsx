import { Link } from 'react-router';
import LoadError from '../../components/LoadError.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listAttempts } from '../../services/attemptsService.js';
import { listLessons } from '../../services/lessonsService.js';
import { formatDateTime } from '../../utils/forms.js';
import LessonCard from '../lessons/LessonCard.jsx';

const ACTIVE_QUERY = { status: 'in_progress', limit: 20 };
const NEWEST_QUERY = { sort: '-publishedAt', limit: 3 };

/** Quizzes whose timer is running. Hidden when there are none. */
function ActiveQuizzes() {
  const { status, data, error, reload } = useApiQuery(listAttempts, ACTIVE_QUERY);

  if (status === 'error') {
    return (
      <LoadError title="Couldn't check for quizzes in progress" error={error} onRetry={reload} />
    );
  }
  if (!data?.items.length) return null;
  return (
    <Card as="section" aria-labelledby="active-heading">
      <h2 id="active-heading" className="font-semibold text-ink-900">
        Quizzes in progress
      </h2>
      <ul className="mt-2 divide-y divide-ink-200">
        {data.items.map((attempt) => (
          <li
            key={attempt.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
          >
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-medium text-ink-900">{attempt.quiz.title}</p>
              <p className="text-sm text-ink-500">Ends {formatDateTime(attempt.expiresAt)}</p>
            </div>
            <ButtonLink
              size="sm"
              to={`/student/attempts/${attempt.id}`}
              aria-label={`Continue ${attempt.quiz.title}`}
            >
              Continue
            </ButtonLink>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function NewestLessons() {
  const { status, data, error, reload } = useApiQuery(listLessons, NEWEST_QUERY);

  return (
    <section aria-labelledby="newest-heading" className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="newest-heading" className="text-lg font-semibold text-ink-900">
          Newest lessons
        </h2>
        <Link to="/student/lessons" className="text-sm font-medium text-brand-700 hover:underline">
          All lessons
        </Link>
      </div>
      {status === 'loading' && <Spinner label="Loading lessons" />}
      {status === 'error' && (
        <LoadError title="Couldn't load lessons" error={error} onRetry={reload} />
      )}
      {data && data.items.length === 0 && (
        <EmptyState title="No lessons yet">
          Lessons appear here once a teacher publishes them.
        </EmptyState>
      )}
      {data?.items.length > 0 && (
        <ul aria-label="Newest lessons" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((lesson) => (
            <LessonCard key={lesson.id} lesson={lesson} as="h3" />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Student dashboard content: running quizzes first, then what to read next. */
export default function StudentOverview() {
  return (
    <>
      <ActiveQuizzes />
      <NewestLessons />
    </>
  );
}
