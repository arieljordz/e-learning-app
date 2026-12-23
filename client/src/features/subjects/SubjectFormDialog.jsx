import { useState } from 'react';
import { Save, X } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { createSubject, updateSubject } from '../../services/subjectsService.js';
import { toFieldErrors } from '../../utils/forms.js';

/** Create a subject, or edit the given one. Mount it fresh each time it opens. */
export default function SubjectFormDialog({ subject, onClose, onSaved }) {
  const [values, setValues] = useState({
    name: subject?.name ?? '',
    description: subject?.description ?? '',
  });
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
    try {
      onSaved(subject ? await updateSubject(subject.id, values) : await createSubject(values));
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') setFieldErrors(toFieldErrors(error.details));
      else if (error.code === 'SUBJECT_NAME_TAKEN') setFieldErrors({ name: error.message });
      else setFormError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title={subject ? 'Edit subject' : 'New subject'}>
      <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField
          label="Name"
          name="name"
          maxLength={80}
          value={values.name}
          onChange={onChange}
          error={fieldErrors.name}
        />
        <TextAreaField
          label="Description (optional)"
          name="description"
          maxLength={500}
          value={values.description}
          onChange={onChange}
          error={fieldErrors.description}
        />
        <div className="flex justify-end gap-2 pt-2 max-sm:*:flex-1">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Save} type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : subject ? 'Save changes' : 'Create subject'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
