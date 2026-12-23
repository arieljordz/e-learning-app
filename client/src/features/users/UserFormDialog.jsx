import { useState } from 'react';
import { Save, UserPlus, X } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { createUser, updateUser } from '../../services/usersService.js';
import { toFieldErrors } from '../../utils/forms.js';
import { createUserSchema, userFormSchema } from '../auth/schemas.js';

const ROLE_OPTIONS = [
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'admin', label: 'Admin' },
];

function initialValues(user) {
  return {
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    email: user?.email ?? '',
    role: user?.role ?? 'student',
    password: '',
  };
}

/**
 * Create a user (with a temporary password) or edit one. Render with a
 * `key` that changes per user so the form resets.
 * @param {{ open: boolean, user?: object | null, isSelf?: boolean, onClose: () => void, onSaved: (user: object, created: boolean) => void }} props
 */
export default function UserFormDialog({ open, user, isSelf = false, onClose, onSaved }) {
  const editing = Boolean(user);
  const [values, setValues] = useState(() => initialValues(user));
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const onChange = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const schema = editing ? userFormSchema : createUserSchema;
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      let saved;
      if (editing) {
        // Send only changed fields; your own role can't be changed.
        const changes = Object.fromEntries(
          Object.entries(parsed.data).filter(
            ([field, value]) => value !== user[field] && !(isSelf && field === 'role'),
          ),
        );
        saved = Object.keys(changes).length ? await updateUser(user.id, changes) : user;
      } else {
        saved = await createUser(parsed.data);
      }
      onSaved(saved, !editing);
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') setFieldErrors(toFieldErrors(error.details));
      else if (error.code === 'EMAIL_TAKEN') setFieldErrors({ email: error.message });
      else setFormError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? 'Edit user' : 'New user'}
      description={
        editing
          ? undefined
          : 'Share the temporary password with the user securely. They must change it at first sign-in.'
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="First name"
            name="firstName"
            value={values.firstName}
            onChange={onChange}
            error={fieldErrors.firstName}
          />
          <TextField
            label="Last name"
            name="lastName"
            value={values.lastName}
            onChange={onChange}
            error={fieldErrors.lastName}
          />
        </div>
        <TextField
          label="Email"
          name="email"
          type="email"
          placeholder="name@example.com"
          autoComplete="off"
          value={values.email}
          onChange={onChange}
          error={fieldErrors.email}
        />
        <SelectField
          label="Role"
          name="role"
          options={ROLE_OPTIONS}
          value={values.role}
          onChange={onChange}
          error={fieldErrors.role}
          disabled={isSelf}
        />
        {isSelf && <p className="text-sm text-ink-500">You can't change your own role.</p>}
        {!editing && (
          <TextField
            label="Temporary password"
            name="password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters."
            value={values.password}
            onChange={onChange}
            error={fieldErrors.password}
          />
        )}
        <div className="flex justify-end gap-2 pt-2 max-sm:*:flex-1">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={editing ? Save : UserPlus} type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : editing ? 'Save changes' : 'Create user'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
