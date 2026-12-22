import { useState } from 'react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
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
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">Lessons</h1>
        <p className="mt-1 text-sm text-ink-500">Choose something to read.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_14rem_12rem]">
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
          label="Type"
          options={TYPE_OPTIONS}
          value={filters.type}
          onChange={updateFilter('type')}
        />
      </div>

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
        <EmptyState title="No lessons found">
          {q || filters.subjectId || filters.type
            ? 'Try a different search or filter.'
            : 'Lessons appear here once a teacher publishes them.'}
        </EmptyState>
      )}
      {lessons.length > 0 && (
        <>
          <ul aria-label="Lessons" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
