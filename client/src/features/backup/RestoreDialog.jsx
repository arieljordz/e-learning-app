import { useEffect, useId, useState } from 'react';
import { ArrowRight, RefreshCw, RotateCcw, X } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { labelClass } from '../../components/ui/fieldClass.js';
import { formatDateTime } from '../../utils/forms.js';
import DownloadBackupForm from './DownloadBackupForm.jsx';
import { useRestore } from './useRestore.js';

const TITLES = {
  choose: 'Choose a backup',
  uploading: 'Choose a backup',
  checking: 'Choose a backup',
  compare: 'Compare with now',
  safety: 'Save how things are now',
  confirm: 'Confirm the restore',
  running: 'Restoring the backup',
  done: 'Backup restored',
  failed: 'The restore failed',
};
const STEP_NUMBERS = { choose: 1, uploading: 1, checking: 1, compare: 2, safety: 3, confirm: 4 };

/** The text is announced when it changes, the number beside it is not. */
function Progress({ label, percent }) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between gap-4 text-ink-700">
        <p role="status">{label}</p>
        {percent !== null && <p className="tabular-nums">{percent}%</p>}
      </div>
      <ProgressBar percent={percent ?? 0} />
    </div>
  );
}

const Buttons = ({ children }) => (
  <div className="flex justify-end gap-2 max-sm:*:flex-1">{children}</div>
);

const Cancel = ({ onClick }) => (
  <Button icon={X} variant="secondary" onClick={onClick}>
    Cancel
  </Button>
);

function ChooseStep({ error, onChoose, onCancel }) {
  const id = useId();
  return (
    <div className="space-y-4">
      {error && (
        <Alert tone="error" title="This file can't be restored">
          {error}
        </Alert>
      )}
      <p className="text-ink-700">The file is checked first. Nothing is changed yet.</p>
      <div>
        <label htmlFor={id} className={labelClass}>
          Backup file
        </label>
        <input
          id={id}
          type="file"
          accept=".gz,application/gzip"
          onChange={(event) => {
            const [file] = event.target.files;
            if (file) onChoose(file);
          }}
          className="mt-1 block w-full rounded-lg bg-surface p-2 text-ink-900 ring-1 ring-inset ring-ink-400 file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-brand-100 file:px-4 file:font-semibold file:text-brand-700"
        />
      </div>
      <Buttons>
        <Cancel onClick={onCancel} />
      </Buttons>
    </div>
  );
}

function CompareStep({ backup, onNext, onCancel }) {
  return (
    <div className="space-y-4">
      <p className="text-ink-700">
        This backup was made on <strong>{formatDateTime(backup.createdAt)}</strong>. Everything that
        was added or changed since then will be gone.
      </p>
      <table className="w-full text-left tabular-nums">
        <caption className="sr-only">Number of records now and in the backup</caption>
        <thead className="border-b border-ink-200 text-sm text-ink-500">
          <tr>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Records
            </th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">
              Now
            </th>
            <th scope="col" className="py-2 pl-3 text-right font-semibold">
              Backup
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-200">
          {backup.tables.map(({ name, label, now, backup: count }) => (
            <tr key={name} className={now === count ? 'text-ink-700' : 'font-bold text-ink-900'}>
              <th scope="row" className="py-2 pr-3 font-normal">
                {label}
              </th>
              <td className="px-3 py-2 text-right">{now.toLocaleString()}</td>
              <td className="py-2 pl-3 text-right">{count.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-ink-500">
        Admin accounts are not in the backup and stay as they are.
      </p>
      <Buttons>
        <Cancel onClick={onCancel} />
        <Button iconEnd={ArrowRight} onClick={onNext}>
          Continue
        </Button>
      </Buttons>
    </div>
  );
}

function SafetyStep({ uploadId, onNext, onCancel }) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="space-y-4">
      <p className="text-ink-700">
        Download a backup of how things are now. It is the only way back if you change your mind.
      </p>
      <DownloadBackupForm
        label="Download current data"
        uploadId={uploadId}
        onSaved={() => setSaved(true)}
      />
      <Buttons>
        <Cancel onClick={onCancel} />
        <Button iconEnd={ArrowRight} disabled={!saved} onClick={onNext}>
          Continue
        </Button>
      </Buttons>
    </div>
  );
}

function ConfirmStep({ onConfirm, onCancel }) {
  const [confirmation, setConfirmation] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const passwordError = error?.code === 'INVALID_CURRENT_PASSWORD' ? error.message : null;

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirm({ confirmation, password });
    } catch (apiError) {
      setError(apiError);
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={busy}>
      {error && !passwordError && <Alert tone="error">{error.message}</Alert>}
      <Alert tone="warning">
        This replaces all current data. Teachers and students are signed out, and get the password
        they had when the backup was made. Running quizzes are closed.
      </Alert>
      <TextField
        label="Type RESTORE to confirm"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
      />
      <TextField
        label="Your password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={passwordError}
      />
      <Buttons>
        <Cancel onClick={onCancel} />
        <Button
          icon={RotateCcw}
          variant="danger"
          type="submit"
          loading={busy}
          disabled={confirmation !== 'RESTORE' || !password}
        >
          {busy ? 'Starting…' : 'Replace all data'}
        </Button>
      </Buttons>
    </form>
  );
}

/** Leads through a restore. Can't be closed while the data is being replaced. */
export default function RestoreDialog({ open, onClose }) {
  const { step, percent, upload, error, check, run, cancel, goTo } = useRestore();
  const running = step === 'running';
  const number = STEP_NUMBERS[step];

  useEffect(() => {
    if (!running) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);

  // A new start also empties this tab's memory of the old data.
  const reload = () => window.location.reload();
  function close() {
    if (step === 'done') {
      reload();
      return;
    }
    cancel();
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      locked={running}
      title={TITLES[step]}
      description={number ? `Step ${number} of 4` : undefined}
    >
      {step === 'choose' && <ChooseStep error={error} onChoose={check} onCancel={close} />}
      {(step === 'uploading' || step === 'checking') && (
        <div className="space-y-4">
          <Progress
            label={step === 'uploading' ? 'Sending the file…' : 'Checking every record…'}
            percent={percent}
          />
          <Buttons>
            <Cancel onClick={close} />
          </Buttons>
        </div>
      )}
      {step === 'compare' && (
        <CompareStep backup={upload.backup} onNext={() => goTo('safety')} onCancel={close} />
      )}
      {step === 'safety' && (
        <SafetyStep uploadId={upload.id} onNext={() => goTo('confirm')} onCancel={close} />
      )}
      {step === 'confirm' && <ConfirmStep onConfirm={run} onCancel={close} />}
      {running && (
        <div className="space-y-4">
          <Progress
            label={percent === 100 ? 'Putting the data in place…' : 'Loading the backup…'}
            percent={percent}
          />
          <p className="text-ink-700">Keep this page open. Nobody can change anything meanwhile.</p>
        </div>
      )}
      {step === 'done' && (
        <div className="space-y-4">
          <Alert tone="success" title="All data was replaced">
            You are still signed in. Everyone else has to sign in again.
          </Alert>
          <Buttons>
            <Button icon={RefreshCw} onClick={reload}>
              Reload the app
            </Button>
          </Buttons>
        </div>
      )}
      {step === 'failed' && (
        <div className="space-y-4">
          <Alert tone="error">{error}</Alert>
          <Buttons>
            <Button icon={X} variant="secondary" onClick={close}>
              Close
            </Button>
          </Buttons>
        </div>
      )}
    </Dialog>
  );
}
