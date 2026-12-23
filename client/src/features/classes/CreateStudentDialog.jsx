import { useState } from 'react';
import { Search, UserPlus, X } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { createStudent } from '../../services/classesService.js';
import { toFieldErrors } from '../../utils/forms.js';
import { newStudentSchema } from '../auth/schemas.js';

/**
 * Create a student account that joins the class. `onCreated` gets the student
 * and temporary password; `onSearch` gets an email that already has an account.
 */
export default function CreateStudentDialog({ classId, onClose, onCreated, onSearch }) {
  const [values, setValues] = useState({ firstName: '', lastName: '', email: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [takenEmail, setTakenEmail] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const onChange = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);
    setTakenEmail(null);
    const parsed = newStudentSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      onCreated(await createStudent(classId, parsed.data));
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') setFieldErrors(toFieldErrors(error.details));
      else if (error.code === 'EMAIL_TAKEN') setTakenEmail(parsed.data.email);
      else setFormError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  const field = (name) => ({
    name,
    value: values[name],
    onChange,
    error: fieldErrors[name],
    autoComplete: 'off',
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Create new student"
      description="They join this class right away. You get a temporary password to give them."
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
        {formError && <Alert tone="error">{formError}</Alert>}
        {takenEmail && (
          <Alert tone="error" title="An account with this email already exists">
            <p>
              Search for the email to add that student. If nothing is found, they may already be in
              this class, or ask an admin.
            </p>
            <Button
              icon={Search}
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={() => onSearch(takenEmail)}
            >
              Search for this email
            </Button>
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="First name" maxLength={60} {...field('firstName')} />
          <TextField label="Last name" maxLength={60} {...field('lastName')} />
        </div>
        <TextField
          label="Email"
          type="email"
          placeholder="name@example.com"
          hint="Check it carefully. The student signs in with it, and only an admin can change it."
          {...field('email')}
        />
        <div className="flex justify-end gap-2 pt-2 max-sm:*:flex-1">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={UserPlus} type="submit" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create student'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
