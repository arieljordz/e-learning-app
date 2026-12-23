import { useState } from 'react';
import { Award, Play } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import LoadError from '../../components/LoadError.jsx';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listAttempts, startAttempt } from '../../services/attemptsService.js';
import { getQuiz } from '../../services/quizzesService.js';
import { formatDateTime } from '../../utils/forms.js';
import { formatDuration } from '../quizzes/format.js';
import { describeOutcome, formatScore } from '../results/format.js';

/** Finished attempts with their scores, newest first. */
function PastAttempts({ attempts }) {
  if (attempts.length === 0) return null;
  return (
    <section aria-labelledby="past-heading">
      <h2 id="past-heading" className="text-xl font-bold text-ink-900">
        Your attempts
      </h2>
      <ul className="mt-1 divide-y divide-ink-200">
        {attempts.map((attempt) => (
          <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-x-4 py-1">
            <Link
              to={`/student/attempts/${attempt.id}`}
              className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
            >
              Attempt {attempt.attemptNumber}
            </Link>
            <span className="text-ink-700">
              {!attempt.result.needsGrading && `${formatScore(attempt.result)}, `}
              {describeOutcome(attempt.result)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Start, continue, or explain why neither is possible. */
function StartPanel({ quiz }) {
  // At most 20 attempts and 20 extra ones, so one page holds them all.
  const { status, data, error, reload } = useApiQuery(listAttempts, { quizId: quiz.id, limit: 40 });
  const allowed = quiz.maxAttempts + (quiz.extraAttempts ?? 0);

  if (status === 'error') {
    return <LoadError title="Couldn't load your attempts" error={error} onRetry={reload} />;
  }
  if (!data) return <Spinner label="Loading your attempts" />;
  return (
    <>
      <PastAttempts attempts={data.items.filter((attempt) => attempt.result)} />
      <StartAction
        quiz={quiz}
        active={data.items.find((attempt) => attempt.status === 'in_progress')}
        allowed={allowed}
        left={Math.max(0, allowed - data.pagination.total)}
      />
    </>
  );
}

function StartAction({ quiz, active, allowed, left }) {
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);

  if (active) {
    return (
      <Alert tone="warning" title="You have already started this quiz">
        <p>The timer is running. This attempt ends {formatDateTime(active.expiresAt)}.</p>
        <ButtonLink icon={Play} size="sm" className="mt-3" to={`/student/attempts/${active.id}`}>
          Continue quiz
        </ButtonLink>
      </Alert>
    );
  }
  if (left === 0) {
    return (
      <Alert tone="info" title="No attempts left">
        You have used all your attempts for this quiz.
      </Alert>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button icon={Play} className="max-sm:w-full" onClick={() => setConfirming(true)}>
        Start quiz
      </Button>
      <p className="text-ink-700">
        {left} of {allowed} {allowed === 1 ? 'attempt' : 'attempts'} left
      </p>
      {confirming && (
        <ConfirmDialog
          open
          title="Start the quiz now?"
          description={`You will have ${formatDuration(quiz.durationSeconds)}. The timer keeps running even if you close the page, and this uses one attempt.`}
          confirmLabel="Start quiz"
          confirmIcon={Play}
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            const attempt = await startAttempt(quiz.id);
            navigate(`/student/attempts/${attempt.id}`);
          }}
        />
      )}
    </div>
  );
}

function QuizIntro({ quiz }) {
  const facts = [
    ['Questions', quiz.questionCount],
    ['Time limit', formatDuration(quiz.durationSeconds)],
    ['Total points', quiz.totalPoints],
    ['To pass', `${quiz.passingScorePercent}%`],
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink to={`/student/lessons/${quiz.lesson.id}`}>Back to {quiz.lesson.title}</BackLink>
      <Card className="space-y-6">
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-ink-900 [overflow-wrap:anywhere]">
          {quiz.title}
        </h1>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-ink-500">{label}</dt>
              <dd className="text-lg font-bold text-ink-900">{value}</dd>
            </div>
          ))}
        </dl>
        {quiz.awardsCertificate && (
          <p className="flex items-center gap-2 text-ink-900">
            <Award aria-hidden="true" className="size-6 shrink-0 text-brand-600" />
            You get a certificate when you pass.
          </p>
        )}
        {quiz.instructions && (
          <section aria-labelledby="instructions-heading">
            <h2 id="instructions-heading" className="text-xl font-bold text-ink-900">
              Instructions
            </h2>
            <p className="mt-1 whitespace-pre-line text-ink-700">{quiz.instructions}</p>
          </section>
        )}
        <section aria-labelledby="before-heading">
          <h2 id="before-heading" className="text-xl font-bold text-ink-900">
            Before you start
          </h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-700">
            <li>The timer starts when you start the quiz, and can&apos;t be paused.</li>
            <li>Refreshing or closing the page doesn&apos;t stop or reset the timer.</li>
            <li>Your answers are saved as you choose them.</li>
            <li>You can move between questions in any order.</li>
            <li>Unanswered questions score zero points.</li>
          </ul>
        </section>
        <StartPanel quiz={quiz} />
      </Card>
    </div>
  );
}

/** Instructions and confirmation. The timer starts only from here (P-18). */
export default function QuizIntroPage() {
  const { id } = useParams();
  return (
    <ResourceLoader key={id} fetcher={getQuiz} id={id} noun="quiz">
      {(quiz) => <QuizIntro quiz={quiz} />}
    </ResourceLoader>
  );
}
