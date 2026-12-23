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
import { listQuizzes } from '../../services/quizzesService.js';
import { STATUS_LABELS, STATUS_TONES, toOptions } from '../../utils/contentLabels.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { describeQuiz } from './format.js';

const STATUS_OPTIONS = toOptions(STATUS_LABELS, 'Drafts and published');

/** Quiz management: a teacher's own quizzes, or everyone's for an admin. */
export default function QuizzesPage() {
  const { role } = useSelector(selectCurrentUser);
  const isAdmin = role === 'admin';
  const basePath = `/${role}/quizzes`;
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ status: '', page: 1 });
  const q = useDebouncedValue(search.trim(), 300);
  const { status, data, error, reload } = useApiQuery(listQuizzes, { ...filters, q, limit: 20 });

  const quizzes = data?.items ?? [];
  const filtered = Boolean(q || filters.status);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quizzes"
        description={isAdmin ? 'Quizzes from every teacher.' : 'Timed quizzes for your lessons.'}
      >
        <ButtonLink icon={Plus} to={`${basePath}/new`}>
          New quiz
        </ButtonLink>
      </PageHeader>

      <FilterBar
        activeCount={filters.status ? 1 : 0}
        search={
          <TextField
            label="Search"
            type="search"
            placeholder="Quiz title"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setFilters((current) => ({ ...current, page: 1 }));
            }}
          />
        }
      >
        <SelectField
          label="Status"
          options={STATUS_OPTIONS}
          value={filters.status}
          onChange={(event) => setFilters({ status: event.target.value, page: 1 })}
        />
      </FilterBar>

      {status === 'loading' && <Skeleton label="Loading quizzes" />}
      {status === 'error' && (
        <LoadError title="Couldn't load quizzes" error={error} onRetry={reload} />
      )}
      {data && quizzes.length === 0 && (
        <EmptyState title={filtered ? 'No quizzes found' : 'No quizzes yet'}>
          {filtered
            ? 'Try a different search or filter.'
            : 'Create a quiz for one of your lessons.'}
        </EmptyState>
      )}
      {quizzes.length > 0 && (
        <div>
          <DataList
            label="Quizzes"
            rows={quizzes}
            titleHeader="Title"
            title={(quiz) => (
              <>
                <TitleLink to={`${basePath}/${quiz.id}`}>{quiz.title}</TitleLink>
                <p className="text-sm text-ink-500">{describeQuiz(quiz)}</p>
              </>
            )}
            columns={[
              { header: 'Lesson', cell: (quiz) => quiz.lesson.title },
              ...(isAdmin
                ? [{ header: 'Teacher', cell: (quiz) => quiz.teacher?.name ?? '-' }]
                : []),
            ]}
            badgeHeader="Status"
            badge={(quiz) => (
              <StatusBadge tone={STATUS_TONES[quiz.status]}>
                {STATUS_LABELS[quiz.status]}
              </StatusBadge>
            )}
            actions={(quiz) =>
              quiz.status !== 'archived' && (
                <ButtonLink
                  icon={Pencil}
                  variant="ghost"
                  size="sm"
                  to={`${basePath}/${quiz.id}/edit`}
                  aria-label={`Edit ${quiz.title}`}
                >
                  Edit
                </ButtonLink>
              )
            }
          />
          <Pagination
            label="Quizzes pagination"
            pagination={data.pagination}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </div>
      )}
    </div>
  );
}
