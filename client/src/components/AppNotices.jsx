import { useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { applyUpdate, isUpdateReady, subscribeToUpdate } from '../app/registerServiceWorker.js';
import { isDataReplaced, subscribeToDataVersion } from '../services/dataVersion.js';
import { getServerNotice, subscribeToServerNotice, tryAgain } from '../services/serverWakeUp.js';
import Button from './ui/Button.jsx';

const SERVER_MESSAGES = {
  slow: 'The server is waking up. After a quiet time this can take a minute.',
  failed: 'Cannot reach the server. Trying again…',
  offline: 'You are offline. The app continues when you are connected.',
  stopped: 'The server could not be reached.',
};

/** The status element is always there: screen readers announce only changes inside it. */
function Notice({ message, tone, action, onAction }) {
  return (
    <div role="status" className="print:hidden">
      {message && (
        <div
          className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-3 text-center ${tone}`}
        >
          <p className="min-w-0 text-pretty font-semibold">{message}</p>
          {action && (
            <Button icon={RefreshCw} variant="secondary" size="sm" onClick={onAction}>
              {action}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Messages about the app itself, above every page. They push the page down, not cover it. */
export default function AppNotices() {
  const server = useSyncExternalStore(subscribeToServerNotice, getServerNotice);
  const dataReplaced = useSyncExternalStore(subscribeToDataVersion, isDataReplaced);
  const updateReady = useSyncExternalStore(subscribeToUpdate, isUpdateReady);

  return (
    <>
      <Notice
        message={SERVER_MESSAGES[server]}
        tone="bg-warning-50 text-warning-700"
        action={server === 'stopped' ? 'Try again' : null}
        onAction={tryAgain}
      />
      <Notice
        message={dataReplaced ? 'A backup was restored, so this page is outdated.' : null}
        tone="bg-warning-50 text-warning-700"
        action="Reload"
        onAction={() => window.location.reload()}
      />
      <Notice
        message={updateReady ? 'A new version is ready.' : null}
        tone="bg-brand-100 text-brand-700"
        action="Reload"
        onAction={applyUpdate}
      />
    </>
  );
}
