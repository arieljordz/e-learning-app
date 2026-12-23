import { useState } from 'react';
import { Save, X } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import CheckboxField from '../../components/ui/CheckboxField.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { createClass, updateClass } from '../../services/classesService.js';
import { toFieldErrors } from '../../utils/forms.js';

/** Create a class, or edit the given one. Mount it fresh each time it opens. */
export default function ClassFormDialog({ item, onClose, onSaved }) {
  const [values, setValues] = useState({ name: item?.name ?? '', section: item?.section ?? '' });
  const hadLeaderboard = item?.hasLeaderboard ?? false;
  const [hasLeaderboard, setHasLeaderboard] = useState(hadLeaderboard);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const onChange = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);
    if (!values.name.trim()) {
      setFieldErrors({ name: 'Required.' });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    const input = { ...values, ...(hasLeaderboard !== hadLeaderboard && { hasLeaderboard }) };
    try {
      onSaved(item ? await updateClass(item.id, input) : await createClass(input));
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') setFieldErrors(toFieldErrors(error.details));
      else if (error.code === 'CLASS_NAME_TAKEN') setFieldErrors({ name: error.message });
      else setFormError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title={item ? 'Edit class' : 'New class'}>
      <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField
          label="Name"
          name="name"
          placeholder="Example: Grade 7 Science"
          maxLength={80}
          value={values.name}
          onChange={onChange}
          error={fieldErrors.name}
        />
        <TextField
          label="Section (optional)"
          name="section"
          maxLength={40}
          value={values.section}
          onChange={onChange}
          error={fieldErrors.section}
        />
        <div>
          <CheckboxField
            label="Class leaderboard"
            checked={hasLeaderboard}
            onChange={(event) => setHasLeaderboard(event.target.checked)}
          />
          <p className="pl-8 text-sm text-ink-500">
            Students can compare points. Each student chooses whether to be shown.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-2 max-sm:*:flex-1">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Save} type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : item ? 'Save changes' : 'Create class'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
