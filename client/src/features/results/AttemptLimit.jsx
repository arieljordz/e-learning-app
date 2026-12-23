import { useState } from 'react';
import { Plus, Undo2 } from 'lucide-react';
import LoadError from '../../components/LoadError.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import Toast from '../../components/ui/Toast.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { getAttemptLimit, setExtraAttempts } from '../../services/reportsService.js';

/** The most the API accepts. */
const MAX_EXTRA = 20;

const countAttempts = (count) => `${count} ${count === 1 ? 'attempt' : 'attempts'}`;

/** How often one student may take a quiz, with a way to give them another try. */
export default function AttemptLimit({ quizId, student }) {
  const ids = { quizId, studentId: student.id };
  const { data, status, error, reload } = useApiQuery(getAttemptLimit, ids);
  const [saved, setSaved] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [message, setMessage] = useState(null);
  const limit = saved ?? data;

  async function save(extraAttempts) {
    setSaving(true);
    setSaveError(null);
    try {
      const next = await setExtraAttempts(ids, extraAttempts);
      setSaved(next);
      setMessage(`${student.name} has ${countAttempts(next.left)} left.`);
    } catch (apiError) {
      setMessage(null);
      setSaveError(apiError.message);
    } finally {
      setSaving(false);
    }
  }

  let content = <Spinner label="Loading attempts" />;
  if (status === 'error') {
    content = <LoadError title="Couldn't load attempts" error={error} onRetry={reload} />;
  } else if (limit) {
    const { maxAttempts, extraAttempts, used, left } = limit;
    const allowed = maxAttempts + extraAttempts;
    // Also makes up for a limit that was lowered below what the student had used.
    const oneMore = extraAttempts + 1 + Math.max(0, used - allowed);
    content = (
      <>
        <p className="mt-1 text-ink-700">
          {used} used, {allowed} allowed{extraAttempts > 0 && ` (${extraAttempts} extra)`}, {left}{' '}
          left
        </p>
        <div className="mt-4 flex flex-wrap gap-2 max-sm:*:flex-1">
          <Button
            icon={Plus}
            variant="secondary"
            disabled={saving || oneMore > MAX_EXTRA}
            onClick={() => save(oneMore)}
          >
            Give an extra attempt
          </Button>
          {extraAttempts > 0 && left > 0 && (
            <Button
              icon={Undo2}
              variant="ghost"
              disabled={saving}
              onClick={() => save(extraAttempts - 1)}
            >
              Take one back
            </Button>
          )}
        </div>
        {oneMore > MAX_EXTRA && (
          <p className="mt-2 text-sm text-ink-500">
            A student can get at most {MAX_EXTRA} extra attempts.
          </p>
        )}
      </>
    );
  }

  return (
    <Card>
      <section aria-labelledby="attempt-limit-heading">
        <h2 id="attempt-limit-heading" className="text-xl font-bold text-ink-900">
          Attempts at this quiz
        </h2>
        {saveError && (
          <Alert tone="error" onDismiss={() => setSaveError(null)}>
            {saveError}
          </Alert>
        )}
        {content}
      </section>
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </Card>
  );
}
