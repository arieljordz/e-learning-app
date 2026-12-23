import { useState } from 'react';
import { Check, X } from 'lucide-react';
import Alert from './Alert.jsx';
import Button from './Button.jsx';
import Dialog from './Dialog.jsx';

/** Confirmation for consequential actions. `onConfirm` may return a promise. */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  confirmIcon = Check,
  tone = 'primary',
  onConfirm,
  onClose,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      {error && (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      )}
      <div className="flex justify-end gap-2 max-sm:*:flex-1">
        <Button icon={X} variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button icon={confirmIcon} variant={tone} onClick={confirm} disabled={busy}>
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
