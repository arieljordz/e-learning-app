import { ArrowLeft, Award, ChartColumn } from 'lucide-react';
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
    return (
      <>
        <p className="text-ink-500">This quiz doesn&apos;t show the correct answers.</p>
        {data.essays?.length > 0 && (
          <AnswerReview
            review={data.essays}
            whose="Your answer"
            heading="Your written answers"
            numbered={false}
          />
        )}
      </>
    );
  }
  return <AnswerReview review={data.review} whose="Your answer" />;
}

function describeOutcome({ result: { passed, needsGrading }, hasCertificate }) {
  if (needsGrading) {
    return {
      heading: 'Your quiz is submitted',
      message:
        'Your teacher still has to grade your written answers. Your score appears here then.',
    };
  }
  if (passed) {
    return {
      heading: 'Nice work, you passed',
      message: hasCertificate ? 'You earned a certificate.' : undefined,
    };
  }
  return {
    heading: 'Not passed this time',
    message: 'Read the lesson again. The quiz page shows whether you have attempts left.',
  };
}

/** A student's own finished attempt. */
export default function AttemptResult({ attempt }) {
  // The page submits by itself at zero, which reaches the server just after the deadline.
  const ranOut =
    attempt.status === 'expired' ||
    Date.parse(attempt.submittedAt) >= Date.parse(attempt.expiresAt);

  const { heading, message } = describeOutcome(attempt);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {ranOut && (
        <Alert tone="info" title="Time is up">
          {attempt.result.needsGrading
            ? 'The answers you had saved were submitted.'
            : 'The answers you had saved were graded.'}
        </Alert>
      )}
      <ScoreCard attempt={attempt} heading={heading} details={attempt.quiz.title} message={message}>
        {attempt.hasCertificate && (
          <ButtonLink icon={Award} to={`/student/certificates/${attempt.id}`}>
            View certificate
          </ButtonLink>
        )}
        <ButtonLink
          icon={ArrowLeft}
          variant={attempt.hasCertificate ? 'secondary' : undefined}
          to={`/student/quizzes/${attempt.quiz.id}`}
        >
          Back to quiz
        </ButtonLink>
        <ButtonLink icon={ChartColumn} variant="secondary" to="/student/results">
          My results
        </ButtonLink>
      </ScoreCard>
      <Review attemptId={attempt.id} />
    </div>
  );
}
