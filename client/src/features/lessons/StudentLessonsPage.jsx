import { useState } from 'react';
import FilterBar from '../../components/FilterBar.jsx';
import LoadError from '../../components/LoadError.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { listLessons } from '../../services/lessonsService.js';
import { toOptions } from '../../utils/contentLabels.js';
import { TYPE_LABELS } from './labels.js';
import LessonCard from './LessonCard.jsx';
import { useSubjectOptions } from './useSubjectOptions.js';

const TYPE_OPTIONS = toOptions(TYPE_LABELS, 'All types');

/** Published lessons, newest first. The API never returns drafts to students. */
export default function StudentLessonsPage() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ subjectId: '', type: '', page: 1 });
  const q = useDebouncedValue(search.trim(), 300);
  const { status, data, error, reload } = useApiQuery(listLessons, {
    ...filters,
    q,
    sort: '-publishedAt',
    limit: 12,
  });
  const subjects = useSubjectOptions();

  const updateFilter = (name) => (event) =>
    setFilters((current) => ({ ...current, [name]: event.target.value, page: 1 }));

  const lessons = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Lessons" description="Choose something to read." />

      <FilterBar
        activeCount={[filters.subjectId, filters.type].filter(Boolean).length}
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
          label="Type"
          options={TYPE_OPTIONS}
          value={filters.type}
          onChange={updateFilter('type')}
        />
      </FilterBar>

      {status === 'loading' && <Skeleton label="Loading lessons" layout="cards" />}
      {status === 'error' && (
        <LoadError title="Couldn't load lessons" error={error} onRetry={reload} />
      )}
      {data && lessons.length === 0 && (
        <EmptyState title="No lessons found">
          {q || filters.subjectId || filters.type
            ? 'Try a different search or filter.'
            : 'Lessons appear here once a teacher publishes them.'}
        </EmptyState>
      )}
      {lessons.length > 0 && (
        <>
          <ul aria-label="Lessons" className="grid gap-5 sm:grid-cols-2 sm:gap-7 lg:grid-cols-3">
            {lessons.map((lesson) => (
              <LessonCard key={lesson.id} lesson={lesson} />
            ))}
          </ul>
          <Pagination
            label="Lessons pagination"
            pagination={data.pagination}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </>
      )}
    </div>
  );
}
