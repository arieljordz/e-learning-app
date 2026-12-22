import { formatDateTime } from '../../utils/forms.js';
import { ACTION_LABELS, WARNING_ACTIONS } from './actionLabels.js';
import { describeEntry } from './describeEntry.js';

/** Audit entries, newest first. */
export default function ActivityList({ entries }) {
  return (
    <ol className="divide-y divide-ink-200">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p
              className={`font-semibold ${
                WARNING_ACTIONS.has(entry.action) ? 'text-warning-700' : 'text-ink-900'
              }`}
            >
              {ACTION_LABELS[entry.action] ?? entry.action}
            </p>
            <p className="text-ink-700">{describeEntry(entry)}</p>
          </div>
          <p className="text-sm text-ink-500">
            <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
            {entry.ip && ` from ${entry.ip}`}
          </p>
        </li>
      ))}
    </ol>
  );
}
