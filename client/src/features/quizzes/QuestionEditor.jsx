import { useId } from 'react';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { QUESTION_TYPE_LABELS } from './labels.js';
import { addOption, MAX_OPTIONS, removeOption } from './quizForm.js';

const TRUE_FALSE = [
  { id: 'true', text: 'True' },
  { id: 'false', text: 'False' },
];

/** One question: prompt, options with the correct one selected, points, and explanation. */
export default function QuestionEditor({
  question,
  number,
  isLast,
  errorFor,
  onChange,
  onMove,
  onRemove,
}) {
  const id = useId();
  const isChoice = question.type === 'multiple_choice';
  const set = (name) => (event) => onChange({ ...question, [name]: event.target.value });
  const answerError = errorFor('correctOptionId');

  return (
    <Card as="section" aria-labelledby={`${id}-title`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${id}-title`} className="font-semibold text-ink-900">
          Question {number}
          <span className="ml-2 text-sm font-normal text-ink-500">
            {QUESTION_TYPE_LABELS[question.type]}
          </span>
        </h3>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            disabled={number === 1}
            aria-label={`Move question ${number} up`}
            onClick={() => onMove(-1)}
          >
            Up
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={isLast}
            aria-label={`Move question ${number} down`}
            onClick={() => onMove(1)}
          >
            Down
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Remove question ${number}`}
            onClick={onRemove}
          >
            Remove
          </Button>
        </div>
      </div>

      <TextAreaField
        label="Question"
        rows={2}
        maxLength={1000}
        value={question.prompt}
        onChange={set('prompt')}
        error={errorFor('prompt')}
      />

      <fieldset aria-describedby={answerError ? `${id}-answer-error` : undefined}>
        <legend className="text-sm font-medium text-ink-900">
          {isChoice ? 'Options (select the correct one)' : 'Correct answer'}
        </legend>
        <div className={isChoice ? 'mt-2 space-y-2' : 'mt-2 flex gap-6'}>
          {(isChoice ? question.options : TRUE_FALSE).map((option, index) => {
            const error = isChoice ? errorFor(`options.${index}.text`) : null;
            const radio = (
              <input
                type="radio"
                name={`${id}-answer`}
                className="size-4 shrink-0 accent-brand-600"
                checked={question.correctOptionId === option.id}
                aria-label={isChoice ? `Option ${index + 1} is correct` : undefined}
                onChange={() => onChange({ ...question, correctOptionId: option.id })}
              />
            );
            if (!isChoice) {
              return (
                <label key={option.id} className="flex items-center gap-2 text-sm text-ink-900">
                  {radio}
                  {option.text}
                </label>
              );
            }
            return (
              <div key={option.id}>
                <div className="flex items-center gap-3">
                  {radio}
                  <input
                    aria-label={`Option ${index + 1}`}
                    aria-invalid={error ? 'true' : undefined}
                    aria-describedby={error ? `${id}-option-${index}` : undefined}
                    maxLength={300}
                    value={option.text}
                    onChange={(event) =>
                      onChange({
                        ...question,
                        options: question.options.map((current) =>
                          current.id === option.id
                            ? { ...current, text: event.target.value }
                            : current,
                        ),
                      })
                    }
                    className={`h-10 min-w-0 flex-1 rounded-lg border bg-surface px-3 text-sm text-ink-900 ${
                      error ? 'border-danger-600' : 'border-ink-200 focus:border-brand-500'
                    }`}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={question.options.length <= 2}
                    aria-label={`Remove option ${index + 1}`}
                    onClick={() => onChange(removeOption(question, option.id))}
                  >
                    Remove
                  </Button>
                </div>
                {error && (
                  <p id={`${id}-option-${index}`} className="ml-7 mt-1 text-xs text-danger-700">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        {answerError && (
          <p id={`${id}-answer-error`} className="mt-2 text-xs text-danger-700">
            {answerError}
          </p>
        )}
        {isChoice && question.options.length < MAX_OPTIONS && (
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={() => onChange(addOption(question))}
          >
            Add option
          </Button>
        )}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[7rem_1fr]">
        <TextField
          label="Points"
          type="number"
          min={1}
          max={100}
          value={question.points}
          onChange={set('points')}
          error={errorFor('points')}
        />
        <TextAreaField
          label="Explanation (optional)"
          rows={1}
          maxLength={1000}
          value={question.explanation}
          onChange={set('explanation')}
          error={errorFor('explanation')}
        />
      </div>
    </Card>
  );
}
