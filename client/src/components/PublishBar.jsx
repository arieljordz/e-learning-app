import { useState } from 'react';
import { Archive, ArchiveRestore, EyeOff, Pencil, Send } from 'lucide-react';
import { useLocation } from 'react-router';
import { STATUS_LABELS, STATUS_TONES } from '../utils/contentLabels.js';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';
import ButtonLink from './ui/ButtonLink.jsx';
import ConfirmDialog from './ui/ConfirmDialog.jsx';
import StatusBadge from './ui/StatusBadge.jsx';
import Toast from './ui/Toast.jsx';

/**
 * Status, edit link, and publishing controls for a lesson or quiz. Also shows
 * a message passed by the previous page in `location.state.flash`.
 * @param {{ item: { id: string, status: string }, noun: string, hint: string, editPath: string, messages: Record<string, string>, changeStatus: (id: string, action: string) => Promise<unknown>, onChanged: () => void }} props
 */
export default function PublishBar({
  item,
  noun,
  hint,
  editPath,
  messages,
  changeStatus,
  onChanged,
}) {
  const location = useLocation();
  const [message, setMessage] = useState(location.state?.flash ?? null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function run(action) {
    await changeStatus(item.id, action);
    setError(null);
    setMessage(messages[action]);
    onChanged();
  }

  /** For buttons without a dialog: show progress and errors on the page. */
  const runInline = (action) => async () => {
    setBusy(true);
    try {
      await run(action);
    } catch (failure) {
      setMessage(null);
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  const archived = item.status === 'archived';

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <StatusBadge tone={STATUS_TONES[item.status]}>{STATUS_LABELS[item.status]}</StatusBadge>
          <p className="text-ink-500">{hint}</p>
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:flex-1">
          {!archived && (
            <>
              <Button icon={Archive} variant="ghost" onClick={() => setConfirming(true)}>
                Archive
              </Button>
              <ButtonLink icon={Pencil} variant="secondary" to={editPath}>
                Edit
              </ButtonLink>
            </>
          )}
          {item.status === 'draft' && (
            <Button icon={Send} disabled={busy} onClick={runInline('publish')}>
              Publish
            </Button>
          )}
          {item.status === 'published' && (
            <Button
              icon={EyeOff}
              variant="secondary"
              disabled={busy}
              onClick={runInline('unpublish')}
            >
              Unpublish
            </Button>
          )}
          {archived && (
            <Button icon={ArchiveRestore} disabled={busy} onClick={runInline('restore')}>
              Restore as draft
            </Button>
          )}
        </div>
      </div>

      {error && (
        <Alert tone="error" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}
      <Toast message={message} onDismiss={() => setMessage(null)} />

      {confirming && (
        <ConfirmDialog
          open
          title={`Archive ${noun}?`}
          description="Students will no longer see it. You can restore it later as a draft."
          confirmLabel="Archive"
          confirmIcon={Archive}
          tone="danger"
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            await run('archive');
            setConfirming(false);
          }}
        />
      )}
    </>
  );
}
