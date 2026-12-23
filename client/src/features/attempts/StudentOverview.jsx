import { Play } from 'lucide-react';
import LoadError from '../../components/LoadError.jsx';
import SectionHeader from '../../components/SectionHeader.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useIsPhone } from '../../hooks/useMediaQuery.js';
import { listAttempts } from '../../services/attemptsService.js';
import { listLessons } from '../../services/lessonsService.js';
import { formatDateTime } from '../../utils/forms.js';
import MyClasses from '../classes/MyClasses.jsx';
import LessonCard from '../lessons/LessonCard.jsx';
import ResultList from '../results/ResultList.jsx';

const ACTIVE_QUERY = { status: 'in_progress', limit: 20 };
const RECENT_QUERY = { status: 'finished', limit: 3 };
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
    <section
      aria-labelledby="active-heading"
      className="rounded-2xl bg-fill-strong px-5 py-2 text-white sm:px-8"
    >
      <h2 id="active-heading" className="sr-only">
        Quizzes in progress
      </h2>
      <ul className="divide-y divide-white/25">
        {data.items.map((attempt) => (
          <li
            key={attempt.id}
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 py-4 sm:py-5"
          >
            <div className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">
              <h3 className="text-2xl font-bold leading-snug">{attempt.quiz.title}</h3>
              <p className="mt-1">
                Your quiz is still running. It ends {formatDateTime(attempt.expiresAt)}.
              </p>
            </div>
            <ButtonLink
              icon={Play}
              variant="secondary"
              className="outline-white max-sm:w-full"
              to={`/student/attempts/${attempt.id}`}
              aria-label={`Continue quiz: ${attempt.quiz.title}`}
            >
              Continue quiz
            </ButtonLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RecentResults() {
  const { status, data, error, reload } = useApiQuery(listAttempts, RECENT_QUERY);

  return (
    <section aria-labelledby="recent-heading">
      <SectionHeader id="recent-heading" title="Recent results" to="/student/results">
        All results
      </SectionHeader>
      {status === 'loading' && <Skeleton label="Loading results" />}
      {status === 'error' && (
        <LoadError title="Couldn't load your results" error={error} onRetry={reload} />
      )}
      {data?.items.length === 0 && (
        <p className="text-ink-500">Your scores appear here after a quiz.</p>
      )}
      {data?.items.length > 0 && (
        <ResultList items={data.items} label="Recent results" basePath="/student/attempts" />
      )}
    </section>
  );
}

function NewestLessons() {
  const { status, data, error, reload } = useApiQuery(listLessons, NEWEST_QUERY);

  return (
    <section aria-labelledby="newest-heading" className="space-y-3">
      <SectionHeader id="newest-heading" title="New to read" to="/student/lessons">
        All lessons
      </SectionHeader>
      {status === 'loading' && <Skeleton label="Loading lessons" layout="cards" />}
      {status === 'error' && (
        <LoadError title="Couldn't load lessons" error={error} onRetry={reload} />
      )}
      {data && data.items.length === 0 && (
        <EmptyState title="No lessons yet">
          Lessons appear here once a teacher publishes them.
        </EmptyState>
      )}
      {data?.items.length > 0 && (
        <ul aria-label="New to read" className="grid gap-5 sm:grid-cols-2 sm:gap-7 lg:grid-cols-3">
          {data.items.map((lesson) => (
            <LessonCard key={lesson.id} lesson={lesson} as="h3" />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Student home: running quizzes first. The short list of results comes next on
 * phones, where the lessons below it would otherwise push it off the screen.
 */
export default function StudentOverview() {
  const isPhone = useIsPhone();
  const results = <RecentResults key="results" />;
  const lessons = <NewestLessons key="lessons" />;
  return (
    <>
      <ActiveQuizzes />
      {isPhone ? [results, lessons] : [lessons, results]}
      <MyClasses />
    </>
  );
}
