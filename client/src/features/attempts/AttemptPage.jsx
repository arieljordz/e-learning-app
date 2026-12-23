import { useEffect, useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, LayoutGrid, ListChecks, Send, X } from 'lucide-react';
import { Link, useParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import { buttonClass } from '../../components/ui/buttonClass.js';
import Dialog from '../../components/ui/Dialog.jsx';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard.jsx';
import { useFocusedLayout } from '../../layouts/useFocusedLayout.js';
import { getAttempt, submitAttempt } from '../../services/attemptsService.js';
import { formatClock } from '../quizzes/format.js';
import { MAX_ANSWER_LENGTH, MAX_ESSAY_LENGTH } from '../quizzes/quizForm.js';
import { isAnswered } from './answers.js';
import AttemptResult from './AttemptResult.jsx';
import { useAutosave } from './useAutosave.js';
import { useCountdown } from './useCountdown.js';

/** Numbered buttons for every question, and the way to the review step. */
function QuestionNav({ questions, answers, current, onSelect, onReview }) {
  const answeredCount = questions.filter(({ id }) => isAnswered(answers[id])).length;
  return (
    <div className="space-y-4">
      <p className="text-ink-500">
        {answeredCount} of {questions.length} answered
      </p>
      <nav aria-label="Questions">
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-3">
          {questions.map((question, index) => {
            const answered = isAnswered(answers[question.id]);
            const isCurrent = index === current;
            return (
              <li key={question.id}>
                <button
                  type="button"
                  aria-label={`Question ${index + 1}, ${answered ? 'answered' : 'not answered'}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => onSelect(index)}
                  className={`h-12 w-full rounded-lg text-lg font-bold ring-inset ${
                    answered
                      ? 'bg-fill text-white'
                      : 'bg-surface text-ink-900 ring-1 ring-ink-400 hover:bg-brand-50'
                  } ${isCurrent ? 'outline-3 outline-offset-2 outline-ink-900' : ''}`}
                >
                  {index + 1}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <Button icon={ListChecks} variant="secondary" className="w-full" onClick={onReview}>
        Review and submit
      </Button>
    </div>
  );
}

/** Typing help is off, because it could correct the spelling that is being graded. */
function TextAnswer({ text, onType, onLeave }) {
  return (
    <TextField
      label="Your answer"
      className="mt-5"
      maxLength={MAX_ANSWER_LENGTH}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      value={text}
      onChange={(event) => onType(event.target.value)}
      onBlur={onLeave}
    />
  );
}

function EssayAnswer({ text, onType, onLeave }) {
  return (
    <div className="mt-5">
      <TextAreaField
        label="Your answer"
        rows={10}
        maxLength={MAX_ESSAY_LENGTH}
        value={text}
        onChange={(event) => onType(event.target.value)}
        onBlur={onLeave}
      />
      <p className="mt-1 text-sm text-ink-500">
        {text.length} of {MAX_ESSAY_LENGTH} characters. Your teacher grades this answer.
      </p>
    </div>
  );
}

/** The answer controls that fit the question type. */
function AnswerInput({ question, answer, onChoose, onType, onLeave }) {
  if (question.type === 'fill_blank' || question.type === 'essay') {
    const Input = question.type === 'essay' ? EssayAnswer : TextAnswer;
    return <Input text={answer?.text ?? ''} onType={onType} onLeave={onLeave} />;
  }
  return (
    <OptionList
      options={question.options}
      selectedId={answer?.selectedOptionId}
      onChoose={onChoose}
    />
  );
}

function OptionList({ options, selectedId, onChoose }) {
  const name = useId();
  return (
    <div className="mt-5 space-y-3">
      {options.map((option) => (
        <label
          key={option.id}
          className="flex min-h-14 cursor-pointer items-center gap-4 rounded-xl border-2 border-ink-400 bg-surface px-4 py-2.5 text-lg leading-snug text-ink-900 hover:bg-brand-50 has-checked:border-brand-600 has-checked:bg-brand-100"
        >
          <input
            type="radio"
            name={name}
            className="size-5.5 shrink-0 accent-brand-600"
            checked={selectedId === option.id}
            onChange={() => onChoose(option.id)}
          />
          <span className="min-w-0 [overflow-wrap:anywhere]">{option.text}</span>
        </label>
      ))}
    </div>
  );
}

/** The question text with its answer controls as `children`. */
function Question({ question, number, total, disabled, headingRef, children }) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend ref={headingRef} tabIndex={-1} className="w-full outline-none">
        <span className="block text-ink-500">
          Question {number} of {total}, {question.points}{' '}
          {question.points === 1 ? 'point' : 'points'}
        </span>
        <span className="mt-2 block whitespace-pre-line text-2xl font-bold leading-snug text-ink-900 [overflow-wrap:anywhere] lg:text-3xl lg:leading-snug">
          {question.prompt}
        </span>
      </legend>
      {children}
    </fieldset>
  );
}

/** Last look before submitting: every question, and whether it has an answer. */
function Review({ questions, answers, error, onSelect, headingRef }) {
  const unanswered = questions.filter(({ id }) => !isAnswered(answers[id])).length;
  return (
    <section aria-labelledby="review-heading" className="space-y-5">
      <div>
        <h2
          id="review-heading"
          ref={headingRef}
          tabIndex={-1}
          className="text-3xl font-extrabold tracking-tight text-ink-900 outline-none"
        >
          Review your answers
        </h2>
        <p className="mt-2 text-lg text-ink-700">
          {unanswered > 0
            ? `${unanswered} of ${questions.length} questions unanswered. Choose one to go back to it.`
            : 'Every question has an answer.'}
        </p>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <ol className="divide-y divide-ink-200 border-y border-ink-200">
        {questions.map((question, index) => {
          const answered = isAnswered(answers[question.id]);
          return (
            <li key={question.id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                className="flex min-h-16 w-full items-center gap-3 rounded-lg py-2.5 text-left hover:bg-brand-50"
              >
                <span className="w-7 shrink-0 font-bold tabular-nums">{index + 1}</span>
                <span className="line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {question.prompt}
                </span>
                <span
                  className={`shrink-0 text-sm font-bold ${answered ? 'text-success-700' : 'text-danger-700'}`}
                >
                  {answered ? 'Answered' : 'Not answered'}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="text-ink-700">You can&apos;t change your answers after submitting.</p>
    </section>
  );
}

const SAVE_STATUS = {
  saved: 'All answers saved',
  saving: 'Saving…',
  error: 'Not saved. Trying again…',
};

/** Title, save status, and time left. Stays at the top of the screen. */
function QuizBar({ quiz, saveStatus, timeUp, secondsLeft, answered, total }) {
  const lastMinute = secondsLeft <= 60;
  return (
    <header className="sticky top-0 z-20 border-b border-ink-200 bg-surface">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-2 py-2 sm:px-4">
        <Link
          to={`/student/quizzes/${quiz.id}`}
          aria-label="Leave quiz. The timer keeps running."
          className={buttonClass({ variant: 'ghost', size: 'icon' })}
        >
          <X aria-hidden="true" className="size-6" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-bold leading-snug text-ink-900">{quiz.title}</h1>
          <p
            role="status"
            className={`text-sm leading-snug ${saveStatus === 'error' ? 'font-bold text-danger-700' : 'text-ink-500'}`}
          >
            {timeUp ? 'Time is up. Submitting…' : SAVE_STATUS[saveStatus]}
          </p>
        </div>
        <p
          className={`flex items-center gap-2 pr-2 text-2xl font-extrabold tabular-nums ${lastMinute ? 'text-danger-700' : 'text-ink-900'}`}
        >
          <Clock aria-hidden="true" className="size-6" />
          <span className="sr-only">Time left: </span>
          <span role="timer">{formatClock(secondsLeft)}</span>
        </p>
        <p role="status" className="sr-only">
          {lastMinute && !timeUp ? 'Less than a minute left.' : ''}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Questions answered"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={answered}
        className="h-1.5 bg-brand-100"
      >
        <div
          className="h-full bg-brand-600 transition-[width]"
          style={{ width: `${(answered / total) * 100}%` }}
        />
      </div>
    </header>
  );
}

function ActiveAttempt({ attempt, reload }) {
  const { questions } = attempt;
  const [current, setCurrent] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [timeUp, setTimeUp] = useState(false);
  const headingRef = useRef(null);
  const moved = useRef(false);
  const leaving = useRef(false);
  const { answers, status, choose, type, flush } = useAutosave(attempt, reload);
  useFocusedLayout();

  const secondsLeft = useCountdown(attempt, async () => {
    setTimeUp(true);
    setNavOpen(false);
    try {
      await submitAttempt(attempt.id);
    } catch {
      // The server closes the attempt by itself shortly after the deadline.
      await new Promise((resolve) => setTimeout(resolve, 3_000));
    }
    reload();
  });

  // After moving, take keyboard and screen reader users to the new content.
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo?.(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [current, reviewing]);

  function show(index, review = false) {
    moved.current = true;
    setNavOpen(false);
    setSubmitError(null);
    setCurrent(index);
    setReviewing(review);
  }
  const showReview = () => show(current, true);

  async function submit() {
    setSubmitting(true);
    setSubmitError(null);
    try {
      if (!(await flush())) {
        throw new Error("Some answers aren't saved yet. Check your connection and try again.");
      }
      await submitAttempt(attempt.id);
      reload();
    } catch (error) {
      setSubmitError(error.message);
      setSubmitting(false);
    }
  }

  const question = questions[current];
  const isLast = current === questions.length - 1;
  const questionNav = (
    <QuestionNav
      questions={questions}
      answers={answers}
      current={reviewing ? null : current}
      onSelect={(index) => show(index)}
      onReview={showReview}
    />
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <QuizBar
        quiz={attempt.quiz}
        saveStatus={status}
        timeUp={timeUp}
        secondsLeft={secondsLeft}
        answered={questions.filter(({ id }) => isAnswered(answers[id])).length}
        total={questions.length}
      />

      <div className="mx-auto flex w-full max-w-5xl flex-1 gap-12 px-4 py-5 lg:py-9">
        <div className="min-w-0 flex-1">
          {reviewing ? (
            <Review
              questions={questions}
              answers={answers}
              error={submitError}
              onSelect={(index) => show(index)}
              headingRef={headingRef}
            />
          ) : (
            <Question
              key={question.id}
              question={question}
              number={current + 1}
              total={questions.length}
              disabled={timeUp}
              headingRef={headingRef}
            >
              <AnswerInput
                question={question}
                answer={answers[question.id]}
                onChoose={(optionId) => choose(question.id, optionId)}
                onType={(text) => type(question.id, text)}
                onLeave={flush}
              />
            </Question>
          )}
        </div>
        <aside aria-label="All questions" className="hidden w-72 shrink-0 lg:block">
          <h2 className="text-xl font-bold text-ink-900">All questions</h2>
          {questionNav}
        </aside>
      </div>

      <div className="sticky bottom-0 z-20 border-t border-ink-200 bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-5xl justify-between gap-3 px-4 py-3">
          <Button
            icon={ChevronLeft}
            variant="secondary"
            className="flex-1 md:min-w-36 md:flex-none"
            disabled={!reviewing && current === 0}
            onClick={() => (reviewing ? show(current) : show(current - 1))}
          >
            Previous
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-12 lg:hidden"
            aria-label="All questions"
            aria-haspopup="dialog"
            onClick={() => setNavOpen(true)}
          >
            <LayoutGrid aria-hidden="true" className="size-6" />
          </Button>
          {reviewing ? (
            <Button
              icon={Send}
              className="flex-1 md:min-w-36 md:flex-none"
              disabled={timeUp || submitting}
              onClick={submit}
            >
              {submitting ? 'Submitting…' : 'Submit quiz'}
            </Button>
          ) : (
            <Button
              icon={isLast ? ListChecks : undefined}
              iconEnd={isLast ? undefined : ChevronRight}
              className="flex-1 md:min-w-36 md:flex-none"
              onClick={() => (isLast ? showReview() : show(current + 1))}
            >
              {isLast ? 'Review' : 'Next'}
            </Button>
          )}
        </div>
      </div>

      {navOpen && (
        <Dialog open onClose={() => setNavOpen(false)} title="All questions" closeButton>
          {questionNav}
        </Dialog>
      )}
      <UnsavedChangesGuard dirty={status === 'error'} savedRef={leaving} noun="quiz" />
    </div>
  );
}

/** Take a quiz one question at a time, review, submit, then see the score. */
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
