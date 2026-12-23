import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { useSelector } from 'react-redux';
import DataList from '../../components/DataList.jsx';
import FilterBar from '../../components/FilterBar.jsx';
import LoadError from '../../components/LoadError.jsx';
import TitleLink from '../../components/TitleLink.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { listLessons } from '../../services/lessonsService.js';
import { formatDateTime } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { STATUS_LABELS, STATUS_TONES, toOptions } from '../../utils/contentLabels.js';
import { audienceLabel, TYPE_LABELS } from './labels.js';
import { useSubjectOptions } from './useSubjectOptions.js';

const STATUS_OPTIONS = toOptions(STATUS_LABELS, 'Drafts and published');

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
      <PageHeader
        title="Lessons"
        description={
          isAdmin ? 'Lessons from every teacher.' : 'Write lessons and publish them to students.'
        }
      >
        <ButtonLink icon={Plus} to={`${basePath}/new`}>
          New lesson
        </ButtonLink>
      </PageHeader>

      <FilterBar
        activeCount={[filters.subjectId, filters.status].filter(Boolean).length}
        search={
          <TextField
            label="Search"
            type="search"
            placeholder="Title, description, or category"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setFilters((current) => ({ ...current, page: 1 }));
            }}
          />
        }
      >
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
      </FilterBar>

      {status === 'loading' && <Skeleton label="Loading lessons" />}
      {status === 'error' && (
        <LoadError title="Couldn't load lessons" error={error} onRetry={reload} />
      )}
      {data && lessons.length === 0 && (
        <EmptyState title={filtered ? 'No lessons found' : 'No lessons yet'}>
          {filtered
            ? 'Try a different search or filter.'
            : 'Create a lesson to get started. It stays a draft until you publish it.'}
        </EmptyState>
      )}
      {lessons.length > 0 && (
        <div>
          <DataList
            label="Lessons"
            rows={lessons}
            titleHeader="Title"
            title={(lesson) => (
              <>
                <TitleLink to={`${basePath}/${lesson.id}`}>{lesson.title}</TitleLink>
                <p className="text-sm text-ink-500">
                  {TYPE_LABELS[lesson.type]} in {lesson.subject?.name}
                </p>
              </>
            )}
            columns={[
              ...(isAdmin
                ? [{ header: 'Teacher', cell: (lesson) => lesson.teacher?.name ?? '-' }]
                : []),
              { header: 'For', cell: audienceLabel, wideOnly: true },
              {
                header: 'Updated',
                cell: (lesson) => formatDateTime(lesson.updatedAt),
                wideOnly: true,
              },
            ]}
            badgeHeader="Status"
            badge={(lesson) => (
              <StatusBadge tone={STATUS_TONES[lesson.status]}>
                {STATUS_LABELS[lesson.status]}
              </StatusBadge>
            )}
            actions={(lesson) =>
              lesson.status !== 'archived' && (
                <ButtonLink
                  icon={Pencil}
                  variant="ghost"
                  size="sm"
                  to={`${basePath}/${lesson.id}/edit`}
                  aria-label={`Edit ${lesson.title}`}
                >
                  Edit
                </ButtonLink>
              )
            }
          />
          <Pagination
            label="Lessons pagination"
            pagination={data.pagination}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </div>
      )}
    </div>
  );
}
