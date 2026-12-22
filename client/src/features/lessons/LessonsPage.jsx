import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { listLessons } from '../../services/lessonsService.js';
import { formatDateTime } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { STATUS_LABELS, STATUS_TONES, toOptions } from '../../utils/contentLabels.js';
import { TYPE_LABELS } from './labels.js';
import { useSubjectOptions } from './useSubjectOptions.js';

const STATUS_OPTIONS = toOptions(STATUS_LABELS, 'Drafts and published');
const TH = 'px-3 py-3 font-medium';

/** Lesson management: a teacher's own lessons, or everyone's for an admin. */
export default function LessonsPage() {
  const { role } = useSelector(selectCurrentUser);
  const isAdmin = role === 'admin';
  const basePath = `/${role}/lessons`;
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ status: '', subjectId: '', page: 1 });
  const q = useDebouncedValue(search.trim(), 300);
  const { status, data, error, reload } = useApiQuery(listLessons, { ...filters, q, limit: 20 });
  const subjects = useSubjectOptions();

  const updateFilter = (name) => (event) =>
    setFilters((current) => ({ ...current, [name]: event.target.value, page: 1 }));

  const lessons = data?.items ?? [];
  const filtered = Boolean(q || filters.status || filters.subjectId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">Lessons</h1>
          <p className="mt-1 text-sm text-ink-500">
            {isAdmin
              ? 'Lessons from every teacher.'
              : 'Write lessons and publish them to students.'}
          </p>
        </div>
        <ButtonLink to={`${basePath}/new`}>New lesson</ButtonLink>
      </div>

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_14rem_14rem]">
          <TextField
            label="Search"
            type="search"
            placeholder="Title, description, or category"
            className="sm:col-span-2 lg:col-span-1"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setFilters((current) => ({ ...current, page: 1 }));
            }}
          />
          <SelectField
            label="Subject"
            options={[{ value: '', label: 'All subjects' }, ...subjects.options]}
            value={filters.subjectId}
            onChange={updateFilter('subjectId')}
          />
          <SelectField
            label="Status"
            options={STATUS_OPTIONS}
            value={filters.status}
            onChange={updateFilter('status')}
          />
        </div>

        <div className="mt-6">
          {status === 'loading' && <Spinner label="Loading lessons" />}
          {status === 'error' && (
            <Alert tone="error" title="Couldn't load lessons">
              <p>{error.message}</p>
              <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>
                Try again
              </Button>
            </Alert>
          )}
          {data && lessons.length === 0 && (
            <EmptyState title={filtered ? 'No lessons found' : 'No lessons yet'}>
              {filtered
                ? 'Try a different search or filter.'
                : 'Create a lesson to get started. It stays a draft until you publish it.'}
            </EmptyState>
          )}
          {lessons.length > 0 && (
            <>
              <div className="-mx-5 overflow-x-auto sm:mx-0">
                <table className="min-w-full text-left text-sm">
                  <caption className="sr-only">Lessons</caption>
                  <thead className="border-b border-ink-200 text-xs uppercase tracking-wide text-ink-500">
                    <tr>
                      <th scope="col" className={`${TH} pl-5 sm:pl-3`}>
                        Title
                      </th>
                      {isAdmin && (
                        <th scope="col" className={TH}>
                          Teacher
                        </th>
                      )}
                      <th scope="col" className={TH}>
                        Status
                      </th>
                      <th scope="col" className={`${TH} hidden md:table-cell`}>
                        Updated
                      </th>
                      <th scope="col" className={`${TH} text-right`}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-200">
                    {lessons.map((lesson) => (
                      <tr key={lesson.id}>
                        <td className="py-3 pl-5 pr-3 sm:pl-3">
                          <Link
                            to={`${basePath}/${lesson.id}`}
                            className="font-medium text-ink-900 hover:text-brand-700 hover:underline"
                          >
                            {lesson.title}
                          </Link>
                          <p className="text-ink-500">
                            {TYPE_LABELS[lesson.type]} · {lesson.subject?.name}
                          </p>
                        </td>
                        {isAdmin && (
                          <td className="px-3 py-3 text-ink-700">{lesson.teacher?.name ?? '-'}</td>
                        )}
                        <td className="px-3 py-3">
                          <StatusBadge tone={STATUS_TONES[lesson.status]}>
                            {STATUS_LABELS[lesson.status]}
                          </StatusBadge>
                        </td>
                        <td className="hidden px-3 py-3 text-ink-500 md:table-cell">
                          {formatDateTime(lesson.updatedAt)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {lesson.status !== 'archived' && (
                            <ButtonLink
                              variant="ghost"
                              size="sm"
                              to={`${basePath}/${lesson.id}/edit`}
                              aria-label={`Edit ${lesson.title}`}
                            >
                              Edit
                            </ButtonLink>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                label="Lessons pagination"
                pagination={data.pagination}
                onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
              />
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
