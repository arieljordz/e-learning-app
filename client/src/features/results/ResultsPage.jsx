import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router';
import LoadError from '../../components/LoadError.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { listQuizzes } from '../../services/quizzesService.js';
import { listResults } from '../../services/reportsService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import QuizSummary from './QuizSummary.jsx';
import ResultList from './ResultList.jsx';

const QUIZ_QUERY = { limit: 100 };

const OUTCOMES = [
  { value: '', label: 'Any result' },
  { value: 'true', label: 'Passed' },
  { value: 'false', label: 'Not passed' },
];

/**
 * Results of a teacher's quizzes, or of every quiz for an admin. Filters are in
 * the address, so links and the Back button keep them; the name search is not,
 * to keep student names out of the browser history.
 */
export default function ResultsPage() {
  const { role } = useSelector(selectCurrentUser);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 300);
  const quizId = params.get('quizId') ?? '';
  const studentId = params.get('studentId') ?? '';
  const passed = params.get('passed') ?? '';
  const page = Number(params.get('page')) || 1;

  const quizzes = useApiQuery(listQuizzes, QUIZ_QUERY);
  const { status, data, error, reload } = useApiQuery(listResults, {
    quizId,
    studentId,
    passed,
    q,
    page,
    limit: 20,
  });
  const items = data?.items ?? [];

  /** Change one filter; anything but paging starts again at page 1. */
  function setFilter(name, value) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('page');
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  }

  const quizOptions = [
    { value: '', label: 'All quizzes' },
    ...(quizzes.data?.items ?? []).map(({ id, title }) => ({ value: id, label: title })),
  ];
  // Archived quizzes are not in the list but can be opened from a link.
  if (quizId && !quizOptions.some(({ value }) => value === quizId)) {
    const title = items.find(({ quiz }) => quiz.id === quizId)?.quiz.title;
    quizOptions.push({ value: quizId, label: title ?? 'Selected quiz' });
  }
  const studentName = items.find(({ student }) => student?.id === studentId)?.student.name;
  const filtered = Boolean(quizId || studentId || passed || q);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">Results</h1>
        <p className="mt-1 text-sm text-ink-500">
          {role === 'admin'
            ? 'Finished attempts on every quiz.'
            : 'Finished attempts on your quizzes.'}
        </p>
      </div>

      {quizId && <QuizSummary key={quizId} quizId={quizId} />}

      <Card>
        <div className="grid gap-4 sm:grid-cols-[1fr_14rem_10rem]">
          <TextField
            label="Search"
            type="search"
            placeholder="Student name"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              if (page > 1) setFilter('page', '');
            }}
          />
          <SelectField
            label="Quiz"
            options={quizOptions}
            value={quizId}
            onChange={(event) => setFilter('quizId', event.target.value)}
          />
          <SelectField
            label="Result"
            options={OUTCOMES}
            value={passed}
            onChange={(event) => setFilter('passed', event.target.value)}
          />
        </div>

        {studentId && (
          <p className="mt-4 flex flex-wrap items-center gap-3 text-sm text-ink-700">
            Showing only {studentName ?? 'one student'}
            <Button variant="secondary" size="sm" onClick={() => setFilter('studentId', '')}>
              Show all students
            </Button>
          </p>
        )}

        <div className="mt-6">
          {status === 'loading' && <Spinner label="Loading results" />}
          {status === 'error' && (
            <LoadError title="Couldn't load results" error={error} onRetry={reload} />
          )}
          {status === 'success' && items.length === 0 && (
            <EmptyState title={filtered ? 'No results found' : 'No results yet'}>
              {filtered
                ? 'Try a different search or filter.'
                : 'Results appear here when students finish a quiz.'}
            </EmptyState>
          )}
          {status !== 'error' && items.length > 0 && (
            <>
              <ResultList items={items} label="Results" basePath={`/${role}/results`} />
              <Pagination
                label="Results pagination"
                pagination={data.pagination}
                onPageChange={(next) => setFilter('page', String(next))}
              />
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
