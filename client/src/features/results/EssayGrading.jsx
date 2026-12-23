import { useRef, useState } from 'react';
import { Save } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard.jsx';
import { gradeEssays } from '../../services/reportsService.js';

const MAX_COMMENT_LENGTH = 2000;

function pointsError(text, max) {
  const value = text.trim() === '' ? NaN : Number(text);
  return Number.isInteger(value) && value >= 0 && value <= max
    ? null
    : `Use a whole number from 0 to ${max}.`;
}

/**
 * Points and a comment for every essay waiting for a grade, saved all at once.
 * @param {{ attempt: object, onGraded: (attempt: object) => void }} props
 */
export default function EssayGrading({ attempt, onGraded }) {
  const essays = attempt.review
    .map((question, index) => ({ ...question, number: index + 1 }))
    .filter(({ earnedPoints }) => earnedPoints === null);
  const [grades, setGrades] = useState(() =>
    Object.fromEntries(essays.map(({ id }) => [id, { points: '', comment: '' }])),
  );
  const [showErrors, setShowErrors] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const form = useRef(null);
  const saved = useRef(false);
  const dirty = Object.values(grades).some(({ points, comment }) => points || comment);

  const setGrade = (id, name) => (event) =>
    setGrades((current) => ({ ...current, [id]: { ...current[id], [name]: event.target.value } }));

  function check(event) {
    event.preventDefault();
    const wrong = essays.findIndex(({ id, points }) => pointsError(grades[id].points, points));
    setShowErrors(true);
    if (wrong === -1) setConfirming(true);
    else form.current.querySelectorAll('input[type="number"]')[wrong].focus();
  }

  return (
    <form ref={form} noValidate onSubmit={check} aria-labelledby="grading-heading">
      <h2 id="grading-heading" className="text-xl font-bold text-ink-900">
        Grade written answers
      </h2>
      <ol className="mt-4 space-y-4">
        {essays.map(({ id, number, prompt, points, text, explanation }) => (
          <li key={id}>
            <Card className="space-y-4">
              <div>
                <p className="text-sm text-ink-500">Question {number}</p>
                <p className="mt-1 whitespace-pre-line text-lg font-semibold text-ink-900 [overflow-wrap:anywhere]">
                  {prompt}
                </p>
              </div>
              <p className="whitespace-pre-line rounded-lg px-4 py-3 text-ink-900 ring-1 ring-inset ring-ink-200 [overflow-wrap:anywhere]">
                {text}
              </p>
              {explanation && (
                <p className="whitespace-pre-line text-ink-700 [overflow-wrap:anywhere]">
                  <span className="font-semibold">Model answer or notes: </span>
                  {explanation}
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
                <TextField
                  label={`Points (0 to ${points})`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={points}
                  value={grades[id].points}
                  onChange={setGrade(id, 'points')}
                  error={showErrors ? pointsError(grades[id].points, points) : null}
                />
                <TextAreaField
                  label="Comment for the student (optional)"
                  rows={2}
                  maxLength={MAX_COMMENT_LENGTH}
                  value={grades[id].comment}
                  onChange={setGrade(id, 'comment')}
                />
              </div>
            </Card>
          </li>
        ))}
      </ol>
      <Button icon={Save} type="submit" className="mt-4 max-sm:w-full">
        Save grades
      </Button>
      {confirming && (
        <ConfirmDialog
          open
          title="Save these grades?"
          description={`${attempt.student.name} will see the final score and your comments. Grades can't be changed afterwards.`}
          confirmLabel="Save grades"
          confirmIcon={Save}
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            const graded = await gradeEssays(
              attempt.id,
              essays.map(({ id }) => ({
                questionId: id,
                points: Number(grades[id].points),
                comment: grades[id].comment,
              })),
            );
            saved.current = true;
            onGraded(graded);
          }}
        />
      )}
      <UnsavedChangesGuard dirty={dirty} savedRef={saved} noun="grading" />
    </form>
  );
}
