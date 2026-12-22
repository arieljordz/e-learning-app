import LoadError from '../../components/LoadError.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listLessonQuizzes } from '../../services/quizzesService.js';
import { describeQuiz } from './format.js';

/** The published quizzes of a lesson. Opening one doesn't start its timer. */
export default function StudentLessonQuizzes({ lessonId }) {
  const { status, data, error, reload } = useApiQuery(listLessonQuizzes, lessonId);
  const quizzes = data?.items ?? [];

  return (
    <Card as="section" aria-labelledby="quizzes-heading">
      <h2 id="quizzes-heading" className="text-lg font-semibold text-ink-900">
        Quizzes
      </h2>
      <div className="mt-3">
        {status === 'loading' && <Spinner label="Loading quizzes" />}
        {status === 'error' && (
          <LoadError title="Couldn't load quizzes" error={error} onRetry={reload} />
        )}
        {data && quizzes.length === 0 && (
          <p className="text-sm text-ink-500">This lesson has no quizzes.</p>
        )}
        {quizzes.length > 0 && (
          <ul className="divide-y divide-ink-200">
            {quizzes.map((quiz) => (
              <li
                key={quiz.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
              >
                <div className="min-w-0 flex-1 basis-60">
                  <h3 className="font-medium text-ink-900">{quiz.title}</h3>
                  <p className="text-sm text-ink-500">{describeQuiz(quiz)}</p>
                </div>
                <ButtonLink
                  variant="secondary"
                  size="sm"
                  to={`/student/quizzes/${quiz.id}`}
                  aria-label={`View quiz: ${quiz.title}`}
                >
                  View quiz
                </ButtonLink>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
