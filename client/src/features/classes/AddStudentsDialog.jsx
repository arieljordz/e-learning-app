import { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import LoadError from '../../components/LoadError.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import CheckboxField from '../../components/ui/CheckboxField.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { addStudents, listCandidates } from '../../services/classesService.js';
import { countStudents } from './format.js';

const LIMIT = 50;
/** The most the API takes in one request. */
const MAX_SELECTED = 100;

/** Pick students who are not in the class yet. Choices are kept while searching. */
export default function AddStudentsDialog({
  classId,
  initialSearch = '',
  onClose,
  onAdded,
  onCreateNew,
}) {
  const [search, setSearch] = useState(initialSearch);
  const q = useDebouncedValue(search.trim(), 300);
  const { status, data, error, reload } = useApiQuery(listCandidates, { classId, q, limit: LIMIT });
  const [selected, setSelected] = useState(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const students = data?.items ?? [];
  const full = selected.size >= MAX_SELECTED;
  const toggle = (id) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  async function onSubmit(event) {
    event.preventDefault();
    if (selected.size === 0 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await addStudents(classId, [...selected]);
      onAdded(selected.size);
    } catch (apiError) {
      setSubmitError(apiError.message);
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title="Add students">
      <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
        {submitError && <Alert tone="error">{submitError}</Alert>}
        <TextField
          label="Search"
          type="search"
          hint="Type a name, or a complete email address."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {status === 'loading' && <Spinner label="Loading students" />}
        {status === 'error' && (
          <LoadError title="Couldn't load students" error={error} onRetry={reload} />
        )}
        {data && students.length === 0 && (
          <p className="text-ink-700">
            {q
              ? 'No student found. They may already be in this class.'
              : 'Every active student is already in this class.'}
          </p>
        )}
        {students.length > 0 && (
          <fieldset>
            <legend className="sr-only">Students</legend>
            <div className="max-h-[40dvh] divide-y divide-ink-200 overflow-y-auto rounded-lg px-3 ring-1 ring-inset ring-ink-200">
              {students.map(({ id, name }) => (
                <CheckboxField
                  key={id}
                  label={name}
                  checked={selected.has(id)}
                  disabled={full && !selected.has(id)}
                  onChange={() => toggle(id)}
                />
              ))}
            </div>
          </fieldset>
        )}
        {data?.pagination.total > students.length && (
          <p className="text-sm text-ink-500">
            Showing {students.length} of {data.pagination.total}. Search to find others.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-700">
          <p>Not registered yet?</p>
          <Button icon={UserPlus} variant="secondary" size="sm" onClick={onCreateNew}>
            Create new student
          </Button>
        </div>
        <p role="status" className="text-ink-700">
          {countStudents(selected.size)} selected
          {full && ', the most you can add at once'}
        </p>
        <div className="flex justify-end gap-2 max-sm:*:flex-1">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={UserPlus} type="submit" disabled={selected.size === 0 || submitting}>
            {submitting ? 'Adding…' : 'Add to class'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
