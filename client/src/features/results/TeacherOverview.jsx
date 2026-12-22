import { Plus } from 'lucide-react';
import LoadError from '../../components/LoadError.jsx';
import SectionHeader from '../../components/SectionHeader.jsx';
import Alert from '../../components/ui/Alert.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listLessons } from '../../services/lessonsService.js';
import { listQuizzes } from '../../services/quizzesService.js';
import { listResults } from '../../services/reportsService.js';
import ResultList from './ResultList.jsx';

const LATEST_QUERY = { limit: 5 };
const TO_GRADE_QUERY = { needsGrading: 'true', limit: 1 };
/** One item is enough to read the total. */
const PUBLISHED_QUERY = { status: 'published', limit: 1 };
const DRAFT_QUERY = { status: 'draft', limit: 1 };

function Count({ fetcher, query, label }) {
  const { status, data } = useApiQuery(fetcher, query);
  const total = data?.pagination.total ?? (status === 'error' ? '-' : '…');
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-3xl font-extrabold tabular-nums text-ink-900">{total}</dd>
    </div>
  );
}

/** Points to attempts with essays to grade. Hidden when there are none. */
function ToGrade() {
  const { data } = useApiQuery(listResults, TO_GRADE_QUERY);
  const total = data?.pagination.total ?? 0;
  if (total === 0) return null;
  return (
    <Alert
      tone="warning"
      title={
        total === 1
          ? '1 submission is waiting for your grade'
          : `${total} submissions are waiting for your grade`
      }
    >
      <ButtonLink size="sm" className="mt-2" to="/teacher/results?needsGrading=true">
        Grade essays
      </ButtonLink>
    </Alert>
  );
}

/** Teacher home: create something, see what is published, and the latest results. */
export default function TeacherOverview() {
  const { status, data, error, reload } = useApiQuery(listResults, LATEST_QUERY);

  return (
    <>
      <ToGrade />
      <div className="flex flex-wrap gap-3 max-sm:*:flex-1">
        <ButtonLink to="/teacher/lessons/new">
          <Plus aria-hidden="true" className="size-5" />
          New lesson
        </ButtonLink>
        <ButtonLink variant="secondary" to="/teacher/quizzes/new">
          <Plus aria-hidden="true" className="size-5" />
          New quiz
        </ButtonLink>
      </div>

      <section aria-labelledby="content-heading">
        <h2 id="content-heading" className="sr-only">
          Your lessons and quizzes
        </h2>
        <Card>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
            <Count fetcher={listLessons} query={PUBLISHED_QUERY} label="Published lessons" />
            <Count fetcher={listLessons} query={DRAFT_QUERY} label="Draft lessons" />
            <Count fetcher={listQuizzes} query={PUBLISHED_QUERY} label="Published quizzes" />
            <Count fetcher={listQuizzes} query={DRAFT_QUERY} label="Draft quizzes" />
          </dl>
        </Card>
      </section>

      <section aria-labelledby="latest-heading">
        <SectionHeader id="latest-heading" title="Latest results" to="/teacher/results">
          All results
        </SectionHeader>
        {status === 'loading' && <Skeleton label="Loading results" />}
        {status === 'error' && (
          <LoadError title="Couldn't load results" error={error} onRetry={reload} />
        )}
        {data?.items.length === 0 && (
          <EmptyState title="No results yet">
            Results appear here when students finish a quiz.
          </EmptyState>
        )}
        {data?.items.length > 0 && (
          <ResultList items={data.items} label="Latest results" basePath="/teacher/results" />
        )}
      </section>
    </>
  );
}
