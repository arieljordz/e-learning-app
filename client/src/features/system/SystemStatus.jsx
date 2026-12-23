import { RefreshCw } from 'lucide-react';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { useHealthCheck } from './useHealthCheck.js';

function StatusRow({ label, tone, value }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-ink-700">{label}</dt>
      <dd>
        <StatusBadge tone={tone}>{value}</StatusBadge>
      </dd>
    </div>
  );
}

/** Shows API and database connectivity: loading, healthy, degraded, and error states. */
export default function SystemStatus() {
  const { state, report, error, retry } = useHealthCheck();

  return (
    <Card as="section" aria-labelledby="system-status-heading">
      <div className="flex items-center justify-between gap-4">
        <h2 id="system-status-heading" className="text-lg font-bold text-ink-900">
          System status
        </h2>
        <Button
          icon={RefreshCw}
          variant="secondary"
          size="sm"
          onClick={retry}
          disabled={state === 'loading'}
        >
          Refresh
        </Button>
      </div>

      <div aria-live="polite" className="mt-2">
        {state === 'loading' && <Spinner label="Checking API status" />}

        {state === 'error' && (
          <div role="alert" className="mt-2 rounded-lg bg-danger-50 p-3 text-danger-700">
            <p className="font-medium">API unreachable</p>
            <p className="mt-1">{error?.message}</p>
          </div>
        )}

        {state === 'success' && report && (
          <dl className="divide-y divide-ink-200">
            <StatusRow label="API" tone="success" value="Online" />
            <StatusRow
              label="Database"
              tone={report.database.reachable ? 'success' : 'warning'}
              value={
                report.database.reachable ? 'Connected' : `Unavailable (${report.database.state})`
              }
            />
            <div className="flex items-center justify-between gap-4 py-2">
              <dt className="text-ink-700">API version</dt>
              <dd className="text-ink-500">{report.version}</dd>
            </div>
          </dl>
        )}
      </div>
    </Card>
  );
}
