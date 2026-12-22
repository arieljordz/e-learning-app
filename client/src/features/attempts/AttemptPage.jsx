import { useEffect, useId, useRef, useState } from 'react';
import { useParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard.jsx';
import { getAttempt, submitAttempt } from '../../services/attemptsService.js';
import { formatClock } from '../quizzes/format.js';
import AttemptResult from './AttemptResult.jsx';
import { useAutosave } from './useAutosave.js';
import { useCountdown } from './useCountdown.js';

function QuestionNav({ questions, answers, current, onSelect }) {
  return (
    <nav aria-label="Questions">
      <ol className="flex flex-wrap gap-2">
        {questions.map((question, index) => {
          const answered = Boolean(answers[question.id]);
          const isCurrent = index === current;
          return (
            <li key={question.id}>
              <button
                type="button"
                aria-label={`Question ${index + 1}, ${answered ? 'answered' : 'not answered'}`}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onSelect(index)}
                className={`size-10 rounded-lg text-sm font-medium ring-inset ${
                  answered
                    ? 'bg-brand-600 text-white'
                    : 'bg-surface text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50'
                } ${isCurrent ? 'outline-2 outline-offset-2 outline-brand-600' : ''}`}
              >
                {index + 1}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Question({ question, number, total, answer, disabled, onAnswer, promptRef }) {
  const name = useId();
  return (
    <fieldset disabled={disabled}>
      <legend ref={promptRef} tabIndex={-1} className="w-full outline-none">
        <span className="block text-sm text-ink-500">
          Question {number} of {total} · {question.points}{' '}
          {question.points === 1 ? 'point' : 'points'}
        </span>
        <span className="mt-1 block whitespace-pre-line text-lg font-medium text-ink-900 [overflow-wrap:anywhere]">
          {question.prompt}
        </span>
      </legend>
      <div className="mt-4 space-y-2">
        {question.options.map((option) => (
          <label
            key={option.id}
            className="flex cursor-pointer items-center gap-3 rounded-lg px-4 py-3 text-ink-900 ring-1 ring-inset ring-ink-200 hover:bg-ink-50 has-checked:bg-brand-50 has-checked:ring-brand-600"
          >
            <input
              type="radio"
              name={name}
              className="size-4 shrink-0 accent-brand-600"
              checked={answer === option.id}
              onChange={() => onAnswer(option.id)}
            />
            <span className="min-w-0 [overflow-wrap:anywhere]">{option.text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const SAVE_STATUS = {
  saved: 'All answers saved',
  saving: 'Saving…',
  error: 'Not saved. Trying again…',
};

function ActiveAttempt({ attempt, reload }) {
  const { questions } = attempt;
  const [current, setCurrent] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [timeUp, setTimeUp] = useState(false);
  const promptRef = useRef(null);
  const moved = useRef(false);
  const leaving = useRef(false);
  const { answers, status, choose, flush } = useAutosave(attempt, reload);

  const secondsLeft = useCountdown(attempt, async () => {
    setTimeUp(true);
    setConfirming(false);
    try {
      await submitAttempt(attempt.id);
    } catch {
      // The server closes the attempt by itself shortly after the deadline.
      await new Promise((resolve) => setTimeout(resolve, 3_000));
    }
    reload();
  });

  // After moving, take keyboard and screen reader users to the new question.
  useEffect(() => {
    if (moved.current) promptRef.current?.focus();
  }, [current]);

  function goTo(index) {
    moved.current = true;
    setCurrent(index);
  }

  async function submit() {
    if (!(await flush())) {
      throw new Error("Some answers aren't saved yet. Check your connection and try again.");
    }
    await submitAttempt(attempt.id);
    reload();
  }

  const question = questions[current];
  const unanswered = questions.filter(({ id }) => !answers[id]).length;
  const lastMinute = secondsLeft <= 60;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-ink-900 [overflow-wrap:anywhere]">
        {attempt.quiz.title}
      </h1>

      {/* Stays visible while scrolling, below the mobile top bar. */}
      <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-surface px-5 py-3 shadow-sm ring-1 ring-ink-200 lg:top-4">
        <p
          className={`font-semibold tabular-nums ${lastMinute ? 'text-danger-700' : 'text-ink-900'}`}
        >
          <span className="sr-only">Time left: </span>
          <span role="timer">{formatClock(secondsLeft)}</span>
        </p>
        <p
          role="status"
          className={`text-sm ${status === 'error' ? 'font-medium text-danger-700' : 'text-ink-500'}`}
        >
          {timeUp ? 'Time is up. Submitting…' : SAVE_STATUS[status]}
        </p>
        <p role="status" className="sr-only">
          {lastMinute && !timeUp ? 'Less than a minute left.' : ''}
        </p>
      </div>

      <div className="space-y-3">
        <p className="text-sm text-ink-700" aria-live="polite">
          {questions.length - unanswered} of {questions.length} answered
        </p>
        <QuestionNav questions={questions} answers={answers} current={current} onSelect={goTo} />
      </div>

      <Card>
        <Question
          key={question.id}
          question={question}
          number={current + 1}
          total={questions.length}
          answer={answers[question.id]?.selectedOptionId}
          disabled={timeUp}
          onAnswer={(optionId) => choose(question.id, optionId)}
          promptRef={promptRef}
        />
        <div className="mt-6 flex justify-between gap-3">
          <Button variant="secondary" disabled={current === 0} onClick={() => goTo(current - 1)}>
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={current === questions.length - 1}
            onClick={() => goTo(current + 1)}
          >
            Next
          </Button>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button disabled={timeUp} onClick={() => setConfirming(true)}>
          Submit quiz
        </Button>
      </div>

      {confirming && (
        <ConfirmDialog
          open
          title="Submit your answers?"
          description={
            unanswered > 0
              ? `${unanswered} of ${questions.length} questions unanswered. You can't change your answers after submitting.`
              : "You can't change your answers after submitting."
          }
          confirmLabel="Submit quiz"
          onClose={() => setConfirming(false)}
          onConfirm={submit}
        />
      )}
      <UnsavedChangesGuard dirty={status === 'error'} savedRef={leaving} noun="quiz" />
    </div>
  );
}

/** Take a quiz one question at a time, then see the score. */
export default function AttemptPage() {
  const { id } = useParams();
  return (
    <ResourceLoader key={id} fetcher={getAttempt} id={id} noun="attempt">
      {(attempt, reload) =>
        attempt.status === 'in_progress' ? (
          // A reload brings new server time and answers, so start fresh from them.
          <ActiveAttempt key={attempt.serverTime} attempt={attempt} reload={reload} />
        ) : (
          <AttemptResult attempt={attempt} />
        )
      }
    </ResourceLoader>
  );
}
