import LoadError from '../../components/LoadError.jsx';
import Alert from '../../components/ui/Alert.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { getAttemptResult } from '../../services/reportsService.js';
import AnswerReview from '../results/AnswerReview.jsx';
import ScoreCard from '../results/ScoreCard.jsx';

/** The server decides whether the student may see the answers. */
function Review({ attemptId }) {
  const { status, data, error, reload } = useApiQuery(getAttemptResult, attemptId);

  if (status === 'error') {
    return <LoadError title="Couldn't load your answers" error={error} onRetry={reload} />;
  }
  if (!data) return <Spinner label="Loading your answers" />;
  if (!data.review) {
    return <p className="text-ink-500">This quiz doesn&apos;t show the correct answers.</p>;
  }
  return <AnswerReview review={data.review} whose="Your answer" />;
}

/** A student's own finished attempt. */
export default function AttemptResult({ attempt }) {
  // The page submits by itself at zero, which reaches the server just after the deadline.
  const ranOut =
    attempt.status === 'expired' ||
    Date.parse(attempt.submittedAt) >= Date.parse(attempt.expiresAt);

  const { passed } = attempt.result;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {ranOut && (
        <Alert tone="info" title="Time is up">
          The answers you had saved were graded.
        </Alert>
      )}
      <ScoreCard
        attempt={attempt}
        heading={passed ? 'Nice work, you passed' : 'Not passed this time'}
        details={attempt.quiz.title}
        message={
          passed
            ? undefined
            : 'Read the lesson again. The quiz page shows whether you have attempts left.'
        }
      >
        <ButtonLink to={`/student/quizzes/${attempt.quiz.id}`}>Back to quiz</ButtonLink>
        <ButtonLink variant="secondary" to="/student/results">
          My results
        </ButtonLink>
      </ScoreCard>
      <Review attemptId={attempt.id} />
    </div>
  );
}
