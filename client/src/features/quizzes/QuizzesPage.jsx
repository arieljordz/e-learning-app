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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">Quizzes</h1>
          <p className="mt-1 text-sm text-ink-500">
            {isAdmin ? 'Quizzes from every teacher.' : 'Timed quizzes for your lessons.'}
          </p>
        </div>
        <ButtonLink to={`${basePath}/new`}>New quiz</ButtonLink>
      </div>

      <Card>
        <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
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
          <SelectField
            label="Status"
            options={STATUS_OPTIONS}
            value={filters.status}
            onChange={(event) => setFilters({ status: event.target.value, page: 1 })}
          />
        </div>

        <div className="mt-6">
          {status === 'loading' && <Spinner label="Loading quizzes" />}
          {status === 'error' && (
            <Alert tone="error" title="Couldn't load quizzes">
              <p>{error.message}</p>
              <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>
                Try again
              </Button>
            </Alert>
          )}
          {data && quizzes.length === 0 && (
            <EmptyState title={filtered ? 'No quizzes found' : 'No quizzes yet'}>
              {filtered
                ? 'Try a different search or filter.'
                : 'Create a quiz for one of your lessons.'}
            </EmptyState>
          )}
          {quizzes.length > 0 && (
            <>
              <ul aria-label="Quizzes" className="divide-y divide-ink-200">
                {quizzes.map((quiz) => (
                  <li
                    key={quiz.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
                  >
                    <div className="min-w-0 flex-1 basis-60">
                      <Link
                        to={`${basePath}/${quiz.id}`}
                        className="font-medium text-ink-900 hover:text-brand-700 hover:underline"
                      >
                        {quiz.title}
                      </Link>
                      <p className="text-sm text-ink-700">
                        {quiz.lesson.title}
                        {isAdmin && quiz.teacher && ` · ${quiz.teacher.name}`}
                      </p>
                      <p className="text-sm text-ink-500">{describeQuiz(quiz)}</p>
                    </div>
                    <StatusBadge tone={STATUS_TONES[quiz.status]}>
                      {STATUS_LABELS[quiz.status]}
                    </StatusBadge>
                    {quiz.status !== 'archived' && (
                      <ButtonLink
                        variant="ghost"
                        size="sm"
                        to={`${basePath}/${quiz.id}/edit`}
                        aria-label={`Edit ${quiz.title}`}
                      >
                        Edit
                      </ButtonLink>
                    )}
                  </li>
                ))}
              </ul>
              <Pagination
                label="Quizzes pagination"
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
