import { useEffect, useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { useSelector } from 'react-redux';
import { Link, useOutletContext } from 'react-router';
import LoadError from '../../components/LoadError.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listNotifications, markAllRead, markRead } from '../../services/notificationsService.js';
import { formatDateTime } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { describeAlert } from './describeAlert.js';

function AlertItem({ alert, role, onOpen }) {
  const { icon: Icon, text, to } = describeAlert(alert, role);
  return (
    <li className="group relative flex items-start gap-3 py-3">
      <Icon
        aria-hidden="true"
        className={`mt-0.5 size-6 shrink-0 ${alert.isRead ? 'text-ink-500' : 'text-brand-600'}`}
      />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <Link
          to={to}
          onClick={onOpen}
          className={`text-ink-900 underline-offset-2 after:absolute after:inset-0 group-hover:underline ${
            alert.isRead ? '' : 'font-bold'
          }`}
        >
          {text}: {alert.title}
        </Link>
        <p className="text-sm text-ink-500">{formatDateTime(alert.createdAt)}</p>
      </div>
      {!alert.isRead && (
        <span className="shrink-0 rounded-full bg-brand-100 px-2.5 py-0.5 text-sm font-semibold text-brand-700">
          New
        </span>
      )}
    </li>
  );
}

/** The user's notifications, newest first. Opening one marks it as read. */
export default function AlertsPage() {
  const { role } = useSelector(selectCurrentUser);
  const { setUnreadAlerts } = useOutletContext();
  const [page, setPage] = useState(1);
  const [failure, setFailure] = useState(null);
  const [saving, setSaving] = useState(false);
  const { status, data, error, reload } = useApiQuery(listNotifications, { page, limit: 20 });

  useEffect(() => {
    if (data) setUnreadAlerts(data.unreadCount);
  }, [data, setUnreadAlerts]);

  function open({ id, isRead }) {
    // The page behind the link matters more than this, so a failure is ignored.
    if (!isRead) markRead(id).then(setUnreadAlerts, () => {});
  }

  async function readAll() {
    setSaving(true);
    setFailure(null);
    try {
      await markAllRead();
      reload();
    } catch (reason) {
      setFailure(reason);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Alerts" description="Kept for 90 days.">
        {data?.unreadCount > 0 && (
          <Button icon={CheckCheck} variant="secondary" disabled={saving} onClick={readAll}>
            Mark all as read
          </Button>
        )}
      </PageHeader>
      {failure && (
        <Alert tone="error" title="Couldn't mark them as read">
          {failure.message}
        </Alert>
      )}
      {status === 'loading' && <Skeleton label="Loading alerts" />}
      {status === 'error' && (
        <LoadError title="Couldn't load your alerts" error={error} onRetry={reload} />
      )}
      {data?.items.length === 0 && (
        <EmptyState title="No alerts yet">
          {role === 'student'
            ? 'New lessons, quizzes, and grades appear here.'
            : 'You are told here when written answers wait for your grade.'}
        </EmptyState>
      )}
      {data?.items.length > 0 && (
        <Card>
          <ul aria-label="Alerts" className="divide-y divide-ink-200">
            {data.items.map((alert) => (
              <AlertItem key={alert.id} alert={alert} role={role} onOpen={() => open(alert)} />
            ))}
          </ul>
          <Pagination
            label="Alerts pagination"
            pagination={data.pagination}
            onPageChange={setPage}
          />
        </Card>
      )}
    </div>
  );
}
