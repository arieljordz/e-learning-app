import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import Dialog from '../../components/ui/Dialog.jsx';

const ignore = () => {};

/**
 * Shows a temporary password once. Only the button closes it, so a stray click
 * or key can't lose a password that can't be shown again.
 */
export default function TemporaryPasswordDialog({ student, temporaryPassword, onDone }) {
  const [copyStatus, setCopyStatus] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopyStatus('Copied.');
    } catch {
      setCopyStatus("Couldn't copy. Select the password and copy it yourself.");
    }
  }

  return (
    <Dialog
      open
      onClose={ignore}
      title="Temporary password"
      description={`Give this to ${student.name}. They must choose their own password when they sign in.`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <code className="select-all rounded-lg px-3 py-2 text-lg text-ink-900 ring-1 ring-inset ring-ink-200">
            {temporaryPassword}
          </code>
          <Button icon={Copy} variant="secondary" onClick={copy}>
            Copy
          </Button>
        </div>
        <p role="status" className="text-sm text-ink-700">
          {copyStatus}
        </p>
        <p className="text-ink-700">Copy or write it down now. It won't be shown again.</p>
        <div className="flex justify-end max-sm:*:flex-1">
          <Button icon={Check} onClick={onDone}>
            Done
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
