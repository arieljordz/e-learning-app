import { useId } from 'react';
import { Plus, X } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { errorClass, fieldClass, labelClass } from '../../components/ui/fieldClass.js';
import { MAX_ACCEPTED_ANSWERS, MAX_ANSWER_LENGTH } from './quizForm.js';

/** The texts that count as correct for a fill-in-the-blank question. */
export default function AcceptedAnswers({ answers, errorFor, onChange }) {
  const id = useId();
  const listError = errorFor('acceptedAnswers');

  return (
    <fieldset aria-describedby={`${id}-hint`}>
      <legend className={labelClass}>Accepted answers</legend>
      <p id={`${id}-hint`} className="mt-1 text-sm text-ink-500">
        Add every wording you would mark as correct. Capital letters and extra spaces don&apos;t
        matter, but spelling does.
      </p>
      <div className="mt-2 space-y-2">
        {answers.map((answer, index) => {
          const error = errorFor(`acceptedAnswers.${index}`);
          const errorId = `${id}-error-${index}`;
          return (
            // Answers are plain texts without ids, and the inputs keep no state of their own.
            <div key={index}>
              <div className="flex items-center">
                <input
                  aria-label={`Accepted answer ${index + 1}`}
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={error ? errorId : undefined}
                  maxLength={MAX_ANSWER_LENGTH}
                  value={answer}
                  onChange={(event) => onChange(answers.with(index, event.target.value))}
                  className={fieldClass(error, 'h-12 min-w-0 flex-1')}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={answers.length <= 1}
                  aria-label={`Remove accepted answer ${index + 1}`}
                  onClick={() => onChange(answers.toSpliced(index, 1))}
                >
                  <X aria-hidden="true" className="size-5" />
                </Button>
              </div>
              {error && (
                <p id={errorId} className={errorClass}>
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {listError && (
        <p data-invalid tabIndex={-1} className={errorClass}>
          {listError}
        </p>
      )}
      {answers.length < MAX_ACCEPTED_ANSWERS && (
        <Button
          icon={Plus}
          variant="secondary"
          size="sm"
          className="mt-3"
          onClick={() => onChange([...answers, ''])}
        >
          Add accepted answer
        </Button>
      )}
    </fieldset>
  );
}
