import { useId } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import { errorClass, fieldClass, labelClass } from '../../components/ui/fieldClass.js';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import AcceptedAnswers from './AcceptedAnswers.jsx';
import { QUESTION_TYPE_LABELS } from './labels.js';
import { addOption, MAX_OPTIONS, removeOption } from './quizForm.js';

const TRUE_FALSE = [
  { id: 'true', text: 'True' },
  { id: 'false', text: 'False' },
];

/**
 * One question: prompt, the options with the correct one selected or the accepted
 * answers (essays have neither), points, and explanation. Collapsed, it shows only the prompt.
 */
export default function QuestionEditor({
  question,
  number,
  isLast,
  open,
  onToggle,
  errorFor,
  onChange,
  onMove,
  onRemove,
}) {
  const id = useId();
  const isChoice = question.type === 'multiple_choice';
  const isEssay = question.type === 'essay';
  const set = (name) => (event) => onChange({ ...question, [name]: event.target.value });
  const answerError = errorFor('correctOptionId');

  return (
    <Card as="section" aria-labelledby={`${id}-title`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-x-2">
        <h3 id={`${id}-title`} className="min-w-0 flex-1 basis-36">
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg text-left text-lg font-bold text-ink-900"
          >
            <ChevronDown
              aria-hidden="true"
              className={`size-5 shrink-0 text-ink-500 ${open ? '' : '-rotate-90'}`}
            />
            <span>
              Question {number}{' '}
              <span className="text-base font-normal text-ink-500">
                {QUESTION_TYPE_LABELS[question.type]}
              </span>
            </span>
          </button>
        </h3>
        <div className="flex">
          <Button
            variant="ghost"
            size="icon"
            disabled={number === 1}
            aria-label={`Move question ${number} up`}
            onClick={() => onMove(-1)}
          >
            <ArrowUp aria-hidden="true" className="size-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={isLast}
            aria-label={`Move question ${number} down`}
            onClick={() => onMove(1)}
          >
            <ArrowDown aria-hidden="true" className="size-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-danger-700"
            aria-label={`Remove question ${number}`}
            onClick={onRemove}
          >
            <Trash2 aria-hidden="true" className="size-5" />
          </Button>
        </div>
        {!open && (
          <p className="line-clamp-2 w-full pb-1 pl-7 text-ink-700 [overflow-wrap:anywhere]">
            {question.prompt || 'No question text yet'}
          </p>
        )}
      </div>

      {open && (
        <>
          <TextAreaField
            label="Question"
            rows={2}
            maxLength={1000}
            placeholder={
              question.type === 'fill_blank' ? 'Example: Plants make food from ____.' : undefined
            }
            value={question.prompt}
            onChange={set('prompt')}
            error={errorFor('prompt')}
          />

          {isEssay && (
            <p className="text-ink-700">
              Students write an answer. You grade it under Results after they submit.
            </p>
          )}
          {question.type === 'fill_blank' && (
            <AcceptedAnswers
              answers={question.acceptedAnswers}
              errorFor={errorFor}
              onChange={(acceptedAnswers) => onChange({ ...question, acceptedAnswers })}
            />
          )}
          {!isEssay && question.type !== 'fill_blank' && (
            <fieldset aria-describedby={answerError ? `${id}-answer-error` : undefined}>
              <legend className={labelClass}>
                {isChoice ? 'Options (select the correct one)' : 'Correct answer'}
              </legend>
              <div className={isChoice ? 'mt-2 space-y-2' : 'mt-1 flex gap-8'}>
                {(isChoice ? question.options : TRUE_FALSE).map((option, index) => {
                  const error = isChoice ? errorFor(`options.${index}.text`) : null;
                  const radio = (
                    <input
                      type="radio"
                      name={`${id}-answer`}
                      className={
                        isChoice
                          ? 'm-3 size-5 shrink-0 accent-brand-600'
                          : 'size-5 shrink-0 accent-brand-600'
                      }
                      data-invalid={answerError && index === 0 ? true : undefined}
                      checked={question.correctOptionId === option.id}
                      aria-label={isChoice ? `Option ${index + 1} is correct` : undefined}
                      onChange={() => onChange({ ...question, correctOptionId: option.id })}
                    />
                  );
                  if (!isChoice) {
                    return (
                      <label
                        key={option.id}
                        className="flex min-h-11 cursor-pointer items-center gap-3 text-ink-900"
                      >
                        {radio}
                        {option.text}
                      </label>
                    );
                  }
                  return (
                    <div key={option.id}>
                      <div className="flex items-center">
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
                          className={fieldClass(error, 'h-12 min-w-0 flex-1')}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={question.options.length <= 2}
                          aria-label={`Remove option ${index + 1}`}
                          onClick={() => onChange(removeOption(question, option.id))}
                        >
                          <X aria-hidden="true" className="size-5" />
                        </Button>
                      </div>
                      {error && (
                        <p id={`${id}-option-${index}`} className={`ml-11 ${errorClass}`}>
                          {error}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              {answerError && (
                <p id={`${id}-answer-error`} className={errorClass}>
                  {answerError}
                </p>
              )}
              {isChoice && question.options.length < MAX_OPTIONS && (
                <Button
                  icon={Plus}
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  onClick={() => onChange(addOption(question))}
                >
                  Add option
                </Button>
              )}
            </fieldset>
          )}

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
              label={
                isEssay ? 'Model answer or grading notes (optional)' : 'Explanation (optional)'
              }
              rows={isEssay ? 3 : 1}
              maxLength={1000}
              value={question.explanation}
              onChange={set('explanation')}
              error={errorFor('explanation')}
            />
          </div>
        </>
      )}
    </Card>
  );
}
