import { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { resetUserPassword } from '../../services/usersService.js';
import { passwordRule } from '../auth/schemas.js';

/** Admin sets a temporary password; the user is signed out and must change it. */
export default function ResetPasswordDialog({ open, user, onClose, onSaved }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    const parsed = passwordRule.safeParse(password);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError(null);
    setFormError(null);
    setSubmitting(true);
    try {
      onSaved(await resetUserPassword(user.id, password));
    } catch (apiError) {
      setFormError(apiError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Set temporary password"
      description={
        user
          ? `${user.firstName} ${user.lastName} will be signed out everywhere and must choose a new password at next sign-in.`
          : undefined
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField
          label="Temporary password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={error}
        />
        <div className="flex justify-end gap-2 max-sm:*:flex-1">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={KeyRound} type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Set password'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
