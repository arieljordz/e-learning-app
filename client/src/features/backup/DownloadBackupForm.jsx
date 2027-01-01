import { useState } from 'react';
import { Download } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { MAX_UPLOAD_BYTES, downloadBackup } from '../../services/backupService.js';
import { saveFile } from '../../utils/saveFile.js';
import { backupFileName } from './backupFile.js';

/** Asks for the password, then saves a backup. `uploadId` marks it as the way back. */
export default function DownloadBackupForm({ label, uploadId, onSaved }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);

  async function onSubmit(event) {
    event.preventDefault();
    setError(null);
    setSaved(null);
    if (!password) {
      setError({ code: 'INVALID_CURRENT_PASSWORD', message: 'Enter your password.' });
      return;
    }
    setBusy(true);
    try {
      // Named after the moment it was asked for, which is when its data is from.
      const name = backupFileName();
      const blob = await downloadBackup({ password, uploadId });
      saveFile(name, blob);
      setSaved({ name, tooLarge: blob.size > MAX_UPLOAD_BYTES });
      setPassword('');
      onSaved?.();
    } catch (apiError) {
      setError(
        apiError.code === 'NETWORK_ERROR'
          ? { message: 'The download broke off, so nothing was saved. Please try again.' }
          : apiError,
      );
    } finally {
      setBusy(false);
    }
  }

  const passwordError = error?.code === 'INVALID_CURRENT_PASSWORD' ? error.message : null;

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={busy}>
      {error && !passwordError && <Alert tone="error">{error.message}</Alert>}
      {saved && (
        <Alert tone="success" title="Backup saved">
          {saved.name}
        </Alert>
      )}
      {saved?.tooLarge && (
        <Alert tone="warning">
          This file is larger than 50 MB, so it can only be restored with the server command.
        </Alert>
      )}
      <TextField
        label="Your password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={passwordError}
      />
      <Button icon={Download} type="submit" loading={busy} className="max-sm:w-full">
        {busy ? 'Making the backup…' : label}
      </Button>
    </form>
  );
}
