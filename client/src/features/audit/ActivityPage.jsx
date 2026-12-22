import { useEffect, useState } from 'react';
import Alert from '../../components/ui/Alert.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { listAuditLogs } from '../../services/usersService.js';
import { formatDateTime } from '../../utils/forms.js';
import { describeEntry } from './describeEntry.js';

const ACTION_LABELS = {
  'auth.login': 'Signed in',
  'auth.login_failed': 'Failed sign-in',
  'auth.logout': 'Signed out',
  'auth.refresh_reuse_detected': 'Session token reuse detected',
  'auth.password_changed': 'Changed password',
  'user.created': 'Created user',
  'user.updated': 'Updated user',
  'user.profile_updated': 'Updated own profile',
  'user.activated': 'Activated user',
  'user.deactivated': 'Deactivated user',
  'user.password_reset': 'Set temporary password',
  'subject.created': 'Created subject',
  'subject.updated': 'Updated subject',
  'subject.archived': 'Archived subject',
  'subject.restored': 'Restored subject',
  'lesson.created': 'Created lesson',
  'lesson.updated': 'Updated lesson',
  'lesson.published': 'Published lesson',
  'lesson.unpublished': 'Unpublished lesson',
  'lesson.archived': 'Archived lesson',
  'lesson.restored': 'Restored lesson',
  'quiz.created': 'Created quiz',
  'quiz.updated': 'Updated quiz',
  'quiz.published': 'Published quiz',
  'quiz.unpublished': 'Unpublished quiz',
  'quiz.archived': 'Archived quiz',
  'quiz.restored': 'Restored quiz',
};

const ACTION_OPTIONS = [
  { value: '', label: 'All actions' },
  ...Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label })),
];

const WARNING_ACTIONS = new Set(['auth.login_failed', 'auth.refresh_reuse_detected']);

/** Admin view of security-relevant platform activity (newest first). */
export default function ActivityPage() {
  const [filters, setFilters] = useState({ action: '', page: 1 });
  const [state, setState] = useState({ status: 'loading', data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    listAuditLogs({ ...filters, limit: 25 }, { signal: controller.signal })
      .then((data) => setState({ status: 'success', data, error: null }))
      .catch((error) => {
        if (!controller.signal.aborted) setState({ status: 'error', data: null, error });
      });
    return () => controller.abort();
  }, [filters]);

  const entries = state.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">Activity</h1>
        <p className="mt-1 text-sm text-ink-500">
          Sign-ins and account changes across the platform.
        </p>
      </div>

      <Card>
        <SelectField
          label="Action"
          className="max-w-xs"
          options={ACTION_OPTIONS}
          value={filters.action}
          onChange={(event) => setFilters({ action: event.target.value, page: 1 })}
        />

        <div className="mt-6">
          {state.status === 'loading' && !state.data && <Spinner label="Loading activity" />}
          {state.status === 'error' && <Alert tone="error">{state.error.message}</Alert>}
          {state.data && entries.length === 0 && <EmptyState title="No activity yet" />}

          {entries.length > 0 && (
            <ol className="divide-y divide-ink-200">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-3"
                >
                  <div>
                    <p
                      className={`text-sm font-medium ${
                        WARNING_ACTIONS.has(entry.action) ? 'text-warning-700' : 'text-ink-900'
                      }`}
                    >
                      {ACTION_LABELS[entry.action] ?? entry.action}
                    </p>
                    <p className="text-sm text-ink-500">{describeEntry(entry)}</p>
                  </div>
                  <p className="text-xs text-ink-500">
                    <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
                    {entry.ip && ` · ${entry.ip}`}
                  </p>
                </li>
              ))}
            </ol>
          )}

          {entries.length > 0 && (
            <Pagination
              label="Activity pagination"
              pagination={state.data.pagination}
              onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
            />
          )}
        </div>
      </Card>
    </div>
  );
}
