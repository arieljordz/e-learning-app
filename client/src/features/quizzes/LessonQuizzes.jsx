import { Plus, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listLessonQuizzes } from '../../services/quizzesService.js';
import { STATUS_LABELS, STATUS_TONES } from '../../utils/contentLabels.js';
import { describeQuiz } from './format.js';

/** Quizzes attached to a lesson, shown to its teacher under the preview. */
export default function LessonQuizzes({ lesson, basePath }) {
  const { status, data, error, reload } = useApiQuery(listLessonQuizzes, lesson.id);
  const quizzes = data?.items ?? [];

  return (
    <Card as="section" aria-labelledby="lesson-quizzes">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="lesson-quizzes" className="text-xl font-bold text-ink-900">
          Quizzes
        </h2>
        {lesson.status !== 'archived' && (
          <ButtonLink
            icon={Plus}
            variant="secondary"
            size="sm"
            to={`${basePath}/new?lesson=${lesson.id}`}
          >
            Add quiz
          </ButtonLink>
        )}
      </div>
      <div className="mt-3">
        {status === 'loading' && <Spinner label="Loading quizzes" />}
        {status === 'error' && (
          <Alert tone="error" title="Couldn't load quizzes">
            <p>{error.message}</p>
            <Button
              icon={RefreshCw}
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={reload}
            >
              Try again
            </Button>
          </Alert>
        )}
        {data && quizzes.length === 0 && (
          <p className="text-ink-500">This lesson has no quizzes yet.</p>
        )}
        {quizzes.length > 0 && (
          <ul className="divide-y divide-ink-200">
            {quizzes.map((quiz) => (
              <li key={quiz.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <Link
                    to={`${basePath}/${quiz.id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-ink-900 [overflow-wrap:anywhere] hover:text-brand-700 hover:underline"
                  >
                    {quiz.title}
                  </Link>
                  <p className="text-ink-500">{describeQuiz(quiz)}</p>
                </div>
                <StatusBadge tone={STATUS_TONES[quiz.status]}>
                  {STATUS_LABELS[quiz.status]}
                </StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
