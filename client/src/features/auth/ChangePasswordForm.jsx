import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { useDispatch } from 'react-redux';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { changePassword } from '../../services/authService.js';
import { toFieldErrors } from '../../utils/forms.js';
import { userUpdated } from './authSlice.js';
import { changePasswordSchema } from './schemas.js';

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

/** Change the signed-in user's password. Other sessions are signed out by the API. */
export default function ChangePasswordForm({
  onSuccess,
  currentPasswordLabel = 'Current password',
}) {
  const dispatch = useDispatch();
  const [values, setValues] = useState(EMPTY);
  const [fieldErrors, setFieldErrors] = useState({});
  const [result, setResult] = useState(null); // { tone, text }
  const [submitting, setSubmitting] = useState(false);

  const onChange = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    setResult(null);
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      const user = await changePassword(parsed.data);
      dispatch(userUpdated(user));
      setValues(EMPTY);
      setResult({
        tone: 'success',
        text: 'Password changed. Your other sessions were signed out.',
      });
      onSuccess?.(user);
    } catch (error) {
      if (error.code === 'INVALID_CURRENT_PASSWORD') {
        setFieldErrors({ currentPassword: error.message });
      } else if (error.code === 'VALIDATION_ERROR') {
        setFieldErrors(toFieldErrors(error.details));
      } else {
        setResult({ tone: 'error', text: error.message });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
      {result && <Alert tone={result.tone}>{result.text}</Alert>}
      <TextField
        label={currentPasswordLabel}
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        value={values.currentPassword}
        onChange={onChange}
        error={fieldErrors.currentPassword}
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters. A long passphrase is best."
        value={values.newPassword}
        onChange={onChange}
        error={fieldErrors.newPassword}
      />
      <TextField
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        value={values.confirmPassword}
        onChange={onChange}
        error={fieldErrors.confirmPassword}
      />
      <Button icon={KeyRound} type="submit" disabled={submitting}>
        {submitting ? 'Saving…' : 'Change password'}
      </Button>
    </form>
  );
}
