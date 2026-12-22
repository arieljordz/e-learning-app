import { useEffect, useId, useRef, useState } from 'react';
import { useParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { getAttempt } from '../../services/attemptsService.js';
import { formatDateTime } from '../../utils/forms.js';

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
                    : 'bg-white text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50'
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

function Question({ question, number, total, answer, onAnswer, promptRef }) {
  const name = useId();
  return (
    <fieldset>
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

function ActiveAttempt({ attempt, reload }) {
  const { questions } = attempt;
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState({});
  const promptRef = useRef(null);
  const moved = useRef(false);

  // The server closes the attempt; reload at the deadline to show that.
  useEffect(() => {
    const remaining = Date.parse(attempt.expiresAt) - Date.parse(attempt.serverTime);
    const timer = setTimeout(reload, Math.max(0, remaining) + 500);
    return () => clearTimeout(timer);
  }, [attempt, reload]);

  // After moving, take keyboard and screen reader users to the new question.
  useEffect(() => {
    if (moved.current) promptRef.current?.focus();
  }, [current]);

  function goTo(index) {
    moved.current = true;
    setCurrent(index);
  }

  const question = questions[current];
  const answeredCount = questions.filter(({ id }) => answers[id]).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 [overflow-wrap:anywhere]">
          {attempt.quiz.title}
        </h1>
        <p className="mt-1 text-sm text-ink-700">Ends {formatDateTime(attempt.expiresAt)}</p>
      </div>

      <Alert tone="warning" title="Answers aren't saved yet">
        Saving and submitting are still being built. Your choices are lost if you leave or refresh
        this page.
      </Alert>

      <div className="space-y-3">
        <p className="text-sm text-ink-700" aria-live="polite">
          {answeredCount} of {questions.length} answered
        </p>
        <QuestionNav questions={questions} answers={answers} current={current} onSelect={goTo} />
      </div>

      <Card>
        <Question
          key={question.id}
          question={question}
          number={current + 1}
          total={questions.length}
          answer={answers[question.id]}
          onAnswer={(optionId) =>
            setAnswers((previous) => ({ ...previous, [question.id]: optionId }))
          }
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
    </div>
  );
}

/** Take a quiz: one question at a time, in any order. */
export default function AttemptPage() {
  const { id } = useParams();
  return (
    <ResourceLoader key={id} fetcher={getAttempt} id={id} noun="attempt">
      {(attempt, reload) =>
        attempt.status === 'in_progress' ? (
          <ActiveAttempt attempt={attempt} reload={reload} />
        ) : (
          <EmptyState title={attempt.status === 'expired' ? 'Time is up' : 'Quiz submitted'}>
            <p>This attempt at {attempt.quiz.title} has ended.</p>
            <ButtonLink
              variant="secondary"
              size="sm"
              className="mt-4"
              to={`/student/quizzes/${attempt.quiz.id}`}
            >
              Back to quiz
            </ButtonLink>
          </EmptyState>
        )
      }
    </ResourceLoader>
  );
}
